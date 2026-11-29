"""report-health (ansible/roles/system/report_health/files/report-health): any user on a sandbox or
devbox VM runs it; root's systemd registers a timer that reports the VM healthy to the logging
service every minute, outside any login. Run here with stubbed commands: nothing is sent,
installed or started; the unit files are checked by systemd itself."""

from __future__ import annotations

import json
import os
import re
import shutil
import stat
import subprocess
from pathlib import Path

import pytest
import yaml

from conftest import REPO

ROLE = REPO / "ansible" / "roles" / "system" / "report_health"
SCRIPT = ROLE / "files" / "report-health"


def stub(folder: Path, name: str, body: str) -> None:
    path = folder / name
    path.write_text(f"#!/bin/bash\n{body}\n")
    path.chmod(path.stat().st_mode | stat.S_IXUSR)


def run(snippet: str, tmp_path: Path, path: str | None = None) -> subprocess.CompletedProcess:
    """The script sourced (its functions only), then `snippet`, with `tmp_path/bin` first on PATH."""
    script = f'source "{SCRIPT}"; PATH="{path or f"{tmp_path}/bin:$PATH"}"; {snippet}'
    return subprocess.run(["bash", "-c", script], capture_output=True, text=True, timeout=60)


@pytest.fixture
def bin_(tmp_path):
    (tmp_path / "bin").mkdir()
    return tmp_path / "bin"


def test_the_report_is_json_with_type_hostname_and_timestamp(tmp_path, bin_):
    stub(bin_, "hostname", 'printf \'%s\' \'vm "a"\\b\'')  # a VM's root may set any hostname
    out = run("body", tmp_path)
    assert out.returncode == 0, out.stderr
    log = json.loads(out.stdout)["log_data"]
    assert log["type"] == "health" and log["hostname"] == 'vm "a"\\b'
    assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", log["timestamp"])


def test_send_posts_it_to_the_logging_service_and_fails_when_it_did_not_arrive(tmp_path, bin_):
    stub(bin_, "hostname", "echo sandbox-a")
    stub(bin_, "curl", f'printf "%s\\n" "$@" > "{tmp_path}/curl"')
    out = run("send", tmp_path)
    assert out.returncode == 0, out.stderr
    args = (tmp_path / "curl").read_text().splitlines()
    assert "https://logging.worms.internal/submit" in args and "Content-Type: application/json" in args
    assert "--max-time" in args and "-f" in "".join(a for a in args if a.startswith("-f"))
    sent = json.loads(args[args.index("--data") + 1])
    assert sent["log_data"] == {"type": "health", "hostname": "sandbox-a", "timestamp": sent["log_data"]["timestamp"]}
    stub(bin_, "curl", "exit 7")  # unreachable: this report fails, the timer's next one comes
    assert run("send", tmp_path).returncode != 0


def test_without_curl_python_sends_it(tmp_path, bin_):
    for tool in ("date", "cat"):
        os.symlink(shutil.which(tool), bin_ / tool)
    stub(bin_, "hostname", "echo sandbox-b")
    stub(bin_, "python3", f'printf "%s\\n" "$@" > "{tmp_path}/python3"')
    out = run("send", tmp_path, path=str(bin_))  # no curl on PATH
    assert out.returncode == 0, out.stderr
    args = (tmp_path / "python3").read_text().splitlines()
    assert "urllib.request" in args[1] and "https://logging.worms.internal/submit" in args
    assert json.loads(args[-1])["log_data"]["hostname"] == "sandbox-b"


def test_root_registers_the_polling_service_and_clears_the_requests(tmp_path, bin_):
    units, requests = tmp_path / "units", tmp_path / "requests"
    units.mkdir()
    requests.mkdir()
    (requests / "1000.42").touch()
    stub(bin_, "systemctl", f'echo "$*" >> "{tmp_path}/systemctl"')
    out = run(f'UNITS="{units}"; REQUESTS="{requests}"; register', tmp_path)
    assert out.returncode == 0, out.stderr
    service, timer = (units / "report-health.service").read_text(), (units / "report-health.timer").read_text()
    assert "Type=oneshot" in service and "ExecStart=/usr/local/bin/report-health send" in service
    assert "StartLimitIntervalSec=0" in service and "TimeoutStartSec=50" in service
    assert "OnActiveSec=0" in timer and "OnCalendar=*-*-* *:*:00" in timer and "WantedBy=timers.target" in timer
    assert (tmp_path / "systemctl").read_text().splitlines() == [
        "daemon-reload", "enable --quiet report-health.timer", "start report-health.timer"]
    assert list(requests.iterdir()) == []


def test_a_failed_registration_says_so_and_is_not_asked_again(tmp_path, bin_):
    """The requests go first: a registration systemd refuses must not have the path unit run it
    again and again."""
    units, requests = tmp_path / "units", tmp_path / "requests"
    units.mkdir()
    requests.mkdir()
    (requests / "1000.42").touch()
    stub(bin_, "systemctl", "exit 1")
    out = run(f'UNITS="{units}"; REQUESTS="{requests}"; register', tmp_path)
    assert out.returncode == 1 and "did not take" in out.stderr
    assert list(requests.iterdir()) == []


def test_any_other_user_asks_root_and_sees_it_registered(tmp_path, bin_):
    requests = tmp_path / "requests"
    requests.mkdir()
    stub(bin_, "id", 'echo 1000')
    stub(bin_, "systemctl", f'echo "$*" >> "{tmp_path}/systemctl"')  # enabled and active
    out = run(f'REQUESTS="{requests}"; main', tmp_path)
    assert out.returncode == 0, out.stderr
    assert "registered" in out.stdout and [p.name.split(".")[0] for p in requests.iterdir()] == ["1000"]
    assert "is-active --quiet report-health.timer" in (tmp_path / "systemctl").read_text()


def test_a_request_root_does_not_act_on_is_said(tmp_path, bin_):
    requests = tmp_path / "requests"
    requests.mkdir()
    stub(bin_, "id", 'echo 1000')
    stub(bin_, "systemctl", "exit 3")  # not running
    stub(bin_, "sleep", "true")
    out = run(f'REQUESTS="{requests}"; WAIT=3; main', tmp_path)
    assert out.returncode == 1 and "not running after 3 s" in out.stderr
    stub(bin_, "id", 'echo 1000')
    out = run(f'REQUESTS="{tmp_path}/nowhere"; main', tmp_path)
    assert out.returncode == 1 and "cannot ask for it" in out.stderr


def _role_units() -> dict[str, str]:
    tasks = yaml.safe_load((ROLE / "tasks" / "main.yml").read_text())
    return {Path(t["ansible.builtin.copy"]["dest"]).name: t["ansible.builtin.copy"]["content"]
            for t in tasks if "content" in t.get("ansible.builtin.copy", {}) and t["ansible.builtin.copy"]["dest"].startswith("/etc/systemd/")}  # fmt: skip


def test_the_role_installs_it_setuid_and_watches_for_requests():
    tasks = yaml.safe_load((ROLE / "tasks" / "main.yml").read_text())
    install = next(t["ansible.builtin.copy"] for t in tasks if t.get("ansible.builtin.copy", {}).get("src") == "report-health")
    assert (install["dest"], install["owner"], install["mode"]) == ("/usr/local/bin/report-health", "root", "4755")
    units = _role_units()
    path = units["report-health-request.path"]
    assert "DirectoryNotEmpty=/run/report-health" in path and "MakeDirectory=yes" in path and "DirectoryMode=1733" in path
    assert "Unit=report-health-register.service" in path and "WantedBy=paths.target" in path
    assert "ExecStart=/usr/local/bin/report-health register" in units["report-health-register.service"]
    started = next(t["ansible.builtin.systemd"] for t in tasks if "ansible.builtin.systemd" in t)
    assert started == {"name": "report-health-request.path", "enabled": True, "state": "started", "daemon_reload": True}
    assert "sudo" not in (ROLE / "tasks" / "main.yml").read_text().replace("No sudo", "")


@pytest.mark.skipif(shutil.which("systemd-analyze") is None, reason="no systemd-analyze")
def test_systemd_takes_every_unit(tmp_path, bin_):
    """The units, as systemd reads them (systemd-analyze verify), their ExecStart this script."""
    units = tmp_path / "units"
    units.mkdir()
    stub(bin_, "systemctl", "true")
    assert run(f'UNITS="{units}"; REQUESTS="{tmp_path}"; SELF="{SCRIPT}"; register', tmp_path).returncode == 0
    for name, content in _role_units().items():
        (units / name).write_text(content.replace("/usr/local/bin/report-health", str(SCRIPT)))
    SCRIPT.chmod(SCRIPT.stat().st_mode | stat.S_IXUSR)
    out = subprocess.run(["systemd-analyze", "verify", *map(str, sorted(units.iterdir()))], capture_output=True, text=True, timeout=60)
    assert out.returncode == 0, out.stdout + out.stderr
