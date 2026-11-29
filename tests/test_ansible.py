"""Static checks of the Ansible side: every playbook parses, every role
template renders with the generated inventory, and the rendered files are
valid for the tool that will read them (nft, bash/shellcheck, systemd).
"""

from __future__ import annotations

import configparser
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

from conftest import REPO, require

ANSIBLE = REPO / "ansible"
PLAYBOOKS = sorted(p.name for p in ANSIBLE.glob("*.yml") if not p.name.startswith("inventory"))


@pytest.fixture(scope="session")
def ansible_env(tmp_path_factory, generated_inventory):
    """ansible.cfg of the repository, without the vault key (not in git)."""
    require("ansible-playbook")
    cfg = configparser.ConfigParser(interpolation=None)
    cfg.read(ANSIBLE / "ansible.cfg")
    roles = ":".join(str(ANSIBLE / p) for p in cfg["defaults"]["roles_path"].split(":"))
    cfg["defaults"]["roles_path"] = roles
    cfg["defaults"]["inventory"] = f"{ANSIBLE / 'inventory.yml'},{generated_inventory}"
    cfg["defaults"].pop("vault_password_file", None)
    path = tmp_path_factory.mktemp("ansible") / "ansible.cfg"
    with open(path, "w") as f:
        cfg.write(f)
    return dict(os.environ, ANSIBLE_CONFIG=str(path), ANSIBLE_NOCOLOR="1")


@pytest.mark.parametrize("playbook", PLAYBOOKS)
def test_playbook_syntax(ansible_env, playbook):
    """Needs the collections the playbooks use (the `ansible` package has
    them; plain ansible-core does not)."""
    proc = subprocess.run(
        ["ansible-playbook", "--syntax-check", "-e", "target=localhost", playbook],
        cwd=ANSIBLE,
        env=ansible_env,
        capture_output=True,
        text=True,
    )
    assert proc.returncode == 0, proc.stdout + proc.stderr


def test_an_inventory_file_ansible_cannot_parse_fails_the_run(ansible_env, tmp_path):
    """Ansible's default is a warning, after which it goes on without that file: every
    play on one of its groups then matches no host, is skipped, and the run succeeds."""
    broken = tmp_path / "inventory.yml"
    broken.write_text("all:\n  children:\n    proxmox_host:\n      hosts: [proxmox.local]\n")
    argv = ["ansible-inventory", "-i", str(broken), "--list"]
    proc = subprocess.run(argv, cwd=ANSIBLE, env=ansible_env, capture_output=True, text=True)
    assert proc.returncode != 0 and "Completely failed to parse inventory source" in proc.stderr, proc.stderr
    default = dict(ansible_env, ANSIBLE_INVENTORY_ANY_UNPARSED_IS_FAILED="False")
    assert subprocess.run(argv, cwd=ANSIBLE, env=default, capture_output=True).returncode == 0


def test_every_vm_group_is_in_the_inventory():
    """A VM key in OpenTofu whose group is missing from inventory.yml would
    get no role groups (and e.g. no audit logging)."""
    groups = yaml.safe_load((ANSIBLE / "inventory.yml").read_text())["all"]["children"]
    for vm in ("database", "dashboard", "orchestrator", "scoring", "logging", "monitor", "dns", "syslog"):
        assert vm in groups
    audit = groups["audit_hosts"]["children"]
    assert "monitor" in audit and "monitor" in groups["tls_hosts"]["children"]
    assert "monitor" in groups["network_monitor_hosts"]["children"]


@pytest.mark.parametrize("name", ["login_sessions", "report_health"])
def test_login_sessions_change_the_sandbox_and_devbox_vms_only(name):
    """Roles login_sessions (KillUserProcesses=no, RemoveIPC=no, lingering) and report_health (a
    setuid script and its sudo rule) on the VMs teams log into and nowhere else: only the plays of
    the `sandbox` and `devbox` groups name them, and those groups hold no gateway
    (scripts/generate_inventory.py). Every other VM keeps the defaults."""
    import importlib.util

    role = ANSIBLE / "roles" / "system" / name
    naming = sorted(str(path.relative_to(ANSIBLE)) for path in ANSIBLE.rglob("*.yml")
                    if role not in path.parents and name in path.read_text())  # fmt: skip
    assert naming == ["SetupDevbox.yml", "SetupSandbox.yml"]
    for playbook, group in (("SetupSandbox.yml", "sandbox"), ("SetupDevbox.yml", "devbox")):
        plays = [play for play in yaml.safe_load((ANSIBLE / playbook).read_text())
                 if name in yaml.safe_dump(play)]  # fmt: skip
        assert [play["hosts"] for play in plays] == [group], playbook
    spec = importlib.util.spec_from_file_location("generate_inventory", REPO / "scripts" / "generate_inventory.py")
    inventory = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(inventory)
    group_of = dict(inventory.VM_STACKS)
    assert group_of["sandbox"]("sandbox_gw") == "sandbox_gw" and group_of["sandbox"]("sandbox-a") == "sandbox"
    assert group_of["devbox"]("devbox-t1-gw") == "devbox_gw" and group_of["devbox"]("ssh_gateway") == "ssh_gateway"
    assert group_of["devbox"]("devbox-t1-a") == "devbox"


def test_monitor_role_in_configure_sequence():
    # Site.yml: the monitor beside the database's own setup (its shipper retries until the grants
    # exist), the grants in the last phase, after the migrations.
    phases = yaml.safe_load((ANSIBLE / "Site.yml").read_text())
    included = [[(t.get("vars") or {}).get("worms_role") or t.get("ansible.builtin.include_role", {}).get("name") for t in play.get("tasks", [])] for play in phases]
    assert "network_monitor" in included[2] and "setup_db_base" in included[2]
    assert included[3][-1] == "setup_db_permissions"


def test_makefile_is_a_thin_wrapper_over_the_cli():
    # All functionality lives in src/manage.py; the Makefile only delegates.
    import re

    makefile = (REPO / "Makefile").read_text()
    targets = set(re.findall(r"^([A-Za-z0-9_-]+):", makefile, re.MULTILINE))
    assert targets == {"all", "destroy", "destroy_all"}, targets
    # Each target calls the CLI (python3 src/manage.py), nothing else builds.
    assert "src/manage.py" in makefile
    assert "$(WORMS) apply --all" in makefile
    assert "$(WORMS) destroy" in makefile
    assert "$(WORMS) destroy --all" in makefile
    assert "tofu" not in makefile and "ansible" not in makefile


# --- rendered templates ------------------------------------------------------

MONITOR_VARS = {
    "monitor_capture_mac": "bc:24:11:aa:bb:cc",
    "network_monitor_capture_iface": "ens20",
    "postgres_db": "mydb",
    "postgres_host": "10.11.0.16",
    "vault_dbuser_network_monitor_password": "secret",
    "ansible_distribution_major_version": "13",
}
MONITOR = "ansible/roles/applications/network_monitor"


def test_host_firewall_ruleset(render, tmp_path):
    require("nft")
    path = tmp_path / "worms.nft"
    path.write_text(render("ansible/roles/host/host_network", "worms.nft.j2"))
    proc = subprocess.run(["nft", "-c", "-f", str(path)], capture_output=True, text=True)
    if proc.returncode != 0:
        errors = [line for line in proc.stderr.splitlines() if "Error:" in line]
        if errors and all("Operation not supported" in e or "Permission denied" in e for e in errors):
            pytest.skip("this kernel cannot check the bridge family (nft -c): " + errors[0])
    assert proc.returncode == 0, proc.stderr
    text = path.read_text()
    # The mirror bridge is receive-only.
    assert 'meta ibrname "vmbr3" counter drop' in text
    # On the services bridge only the gateways open connections: no service VM reaches another.
    assert "ip saddr != { 10.2.0.2, 10.2.0.32/27 } ip daddr != { 10.2.0.2, 10.2.0.32/27 } counter drop" in text
    # Management bridges: VM <-> VM never; the devbox SSH fabric (vmbr7) is not one of them.
    assert 'meta ibrname { "vmbr2", "vmbr5", "vmbr4", "vmbr6" } counter drop' in text


def test_host_firewall_publishes_the_dashboard(render, tmp_path):
    """<WAN>:443 reaches the dashboard's :443, and nothing else of it."""
    require("nft")
    inventory = yaml.safe_load((ANSIBLE / "inventory.yml").read_text())
    assert inventory["all"]["children"]["proxmox_host"]["hosts"]["proxmox.local"]["host_publish_dashboard"] is True
    text = render("ansible/roles/host/host_network", "worms.nft.j2", host_publish_dashboard=True)
    assert 'iifname "vmbr0" fib daddr type local tcp dport 443 dnat ip to 10.10.0.18:443' in text
    assert 'iifname "vmbr0" oifname "vmbr20" ip daddr 10.10.0.18 tcp dport 443' in text
    path = tmp_path / "worms.nft"
    path.write_text(text)
    proc = subprocess.run(["nft", "-c", "-f", str(path)], capture_output=True, text=True)
    if proc.returncode != 0:
        errors = [line for line in proc.stderr.splitlines() if "Error:" in line]
        if errors and all("Operation not supported" in e or "Permission denied" in e for e in errors):
            pytest.skip("this kernel cannot check the bridge family (nft -c): " + errors[0])
    assert proc.returncode == 0, proc.stderr


def _dashboard_vars(tmp_path, host):
    """tls_dns_name and django_allowed_hosts of group_vars/dashboard.yml on a host."""
    out = tmp_path / "out.yml"
    playbook = [{
        "hosts": "localhost",
        "connection": "local",
        "gather_facts": False,
        "vars": {"proxmox": {"node": host}, "infrastructure_ips": {"dashboard": "10.10.0.18"}},
        "tasks": [
            {"ansible.builtin.include_vars": {"file": str(ANSIBLE / "group_vars" / "all.yml")}},
            {"ansible.builtin.include_vars": {"file": str(ANSIBLE / "group_vars" / "dashboard.yml")}},
            {"ansible.builtin.copy": {
                "content": "{{ {'name': tls_dns_name, 'hosts': django_allowed_hosts} | to_yaml }}",
                "dest": str(out),
            }},
        ],
    }]  # fmt: skip
    (tmp_path / "play.yml").write_text(yaml.safe_dump(playbook))
    proc = subprocess.run(["ansible-playbook", "play.yml"], cwd=tmp_path, capture_output=True, text=True)
    return proc, out


@pytest.mark.parametrize(
    "host, public_name",
    [("worms-dev", "worms-dev.mlsec.tu-berlin.de"), ("worms", "worms.mlsec.tu-berlin.de")],
)
def test_dashboard_has_one_public_name_per_host(tmp_path, host, public_name):
    """The name on the certificate and the only name it answers to. Live, it is
    not the host's own: worms serves worms.mlsec.tu-berlin.de."""
    require("ansible-playbook")
    proc, out = _dashboard_vars(tmp_path, host)
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert yaml.safe_load(out.read_text()) == {"name": public_name, "hosts": public_name}


def test_dashboard_on_an_unknown_host_fails_loudly(tmp_path):
    require("ansible-playbook")
    proc, _ = _dashboard_vars(tmp_path, "some-other-host")
    assert proc.returncode != 0


def test_a_lost_handler_cannot_leave_the_ca_untrusted():
    """In the live run the play that copied the CA was interrupted, so its handler
    never ran. Later runs found the file unchanged, and TLS to scoring kept failing."""
    tasks = yaml.safe_load((ANSIBLE / "roles/pki/ca_distribute/tasks/main.yml").read_text())
    check = next(t for t in tasks if t["name"] == "Check the trust store holds the CA")
    assert check["ansible.builtin.stat"]["path"] == "/etc/ssl/certs/worms-internal-ca.pem"
    assert check["notify"] == "Update CA trust" and "not " in check["changed_when"]
    assert any(t.get("ansible.builtin.meta") == "flush_handlers" for t in tasks)


def test_a_devbox_vm_installing_nothing_is_not_silent():
    """One uncached package aborts the whole install. `failed_when: false` hid that
    in the live run: nothing was installed and the job still reported success."""
    tasks = yaml.safe_load((ANSIBLE / "roles/applications/devbox/tasks/main.yml").read_text())
    install = next(t for t in tasks if t["name"] == "Install expected packages")
    assert "failed_when" not in install
    assert install["ansible.builtin.apt"]["install_recommends"] is False


def test_per_team_service_names_resolve():
    entries = yaml.safe_load((ANSIBLE / "group_vars" / "dns.yml").read_text())["dns_entries"]
    names = {entry["name"] for entry in entries}
    assert {"*.scoring.worms.internal", "*.logging.worms.internal"} <= names


def test_the_llm_endpoints_name_resolves_and_the_resolver_still_asks_nobody(render):
    """Its certificate only matches the name, so a worm needs the name. It comes from its own
    zone, with one record, so the offline resolver still refuses every other outside name."""
    role = "ansible/roles/dns/setup_dns"
    shared = yaml.safe_load((ANSIBLE / "group_vars" / "all.yml").read_text())
    name, address = shared["llm_access_name"], shared["llm_access_ip"]
    declared = render(role, "named.conf.local.j2", llm_access_name=name, dns_domain="worms.internal")
    assert f'zone "{name}"' in declared
    zone = render(role, "db.llm.j2", dns_domain="worms.internal")
    records = [line.split() for line in zone.splitlines() if "IN\tA\t" in line or "IN\tCNAME" in line]
    assert records == [["@", "IN", "A", address]]
    options = render(role, "named.conf.options.j2", internet_enabled=False, dns_listen_address="10.2.0.2")
    assert "recursion no;" in options
    assert "recursion yes" not in options and "forwarders" not in options
    tasks = yaml.safe_load((ANSIBLE / "roles/dns/setup_dns/tasks/main.yml").read_text())
    assert any(t.get("ansible.builtin.template", {}).get("src") == "db.llm.j2" for t in tasks)


def test_a_team_key_can_jump_through_the_ssh_gateway_but_run_nothing(render):
    """`restrict` does not stop commands. In the live run a team login got a shell
    on the gateway, reaching every team's VMs and syslog, and scp and sftp worked."""
    keys = [{"public_key": "ssh-ed25519 AAAA me", "comment": "team=t4", "permitopen": ["10.7.0.11:22"]}]
    text = render("ansible/roles/applications/ssh_gateway", "authorized_keys.j2", ssh_gateway_authorized_keys=keys)
    line = next(row for row in text.splitlines() if "ssh-ed25519" in row)
    options = line.split(" ssh-ed25519")[0]
    assert options == 'restrict,port-forwarding,command="/usr/sbin/nologin",permitopen="10.7.0.11:22"'
    tasks = yaml.safe_load((ANSIBLE / "roles/applications/ssh_gateway/tasks/main.yml").read_text())
    account = next(t for t in tasks if "ansible.builtin.user" in t)["ansible.builtin.user"]
    assert account["shell"] == "/usr/sbin/nologin"


def test_a_code_deploy_can_skip_everything_that_needs_the_internet():
    """With devboxes up the internet window stays closed, and pip then hangs for minutes
    (docs/03-manage-py.md). `--skip-tags packages` must leave out every package step."""
    role = ANSIBLE / "roles/applications/django_app/tasks"
    tasks = [task for part in ("setup.yml", "start.yml") for task in yaml.safe_load((role / part).read_text())]
    installers = [t for t in tasks if "ansible.builtin.pip" in t or "ansible.builtin.apt" in t]
    assert len(installers) == 3
    for task in installers:
        assert "packages" in task["tags"], task["name"]


def test_the_orchestrator_is_told_where_teams_reach_the_ssh_gateway():
    """Without it, a team's dev view says "still being built" forever and never
    shows the `ssh -J` command. Found by the live end-to-end run."""
    env = yaml.safe_load((ANSIBLE / "group_vars" / "orchestrator.yml").read_text())["django_extra_env"]
    assert env["DEVBOX_SSH_GATEWAY_HOST"] == "{{ worms_environment.public_name }}"


def test_django_nginx_serves_https_only(render):
    """Nothing answers on port 80: no redirect, no listener."""
    conf = render(NGINX_DJANGO, "worms-tls.conf.j2", tls_dns_name="worms-dev.mlsec.tu-berlin.de")
    assert "listen 443 ssl;" in conf
    assert "listen 80" not in conf and "[::]:80" not in conf


def test_host_publishes_https_only(render):
    text = render("ansible/roles/host/host_network", "worms.nft.j2", host_publish_dashboard=True)
    published = [line for line in text.splitlines() if "10.10.0.18" in line and 'iifname "vmbr0"' in line]
    assert len(published) == 2 and all("tcp dport 443" in line for line in published)


def test_registry_is_read_only_once_the_internet_window_closes(render):
    role = "ansible/roles/private_internet/docker_registry"
    online = yaml.safe_load(render(role, "config.yml.j2", internet_enabled=True))
    offline = yaml.safe_load(render(role, "config.yml.j2", internet_enabled=False))
    assert "maintenance" not in online["storage"]  # still being filled
    assert offline["storage"]["maintenance"]["readonly"]["enabled"] is True


def test_devpi_only_lets_root_modify_and_root_has_a_generated_password(render):
    for internet in (True, False):
        unit = render("ansible/roles/private_internet/devpi", "devpi.service.j2", internet_enabled=internet)
        assert "--restrict-modify root" in unit
    tasks = (ANSIBLE / "roles" / "private_internet" / "devpi" / "tasks" / "main.yml").read_text()
    assert "devpi_root_password" in tasks
    defaults = yaml.safe_load((ANSIBLE / "roles" / "private_internet" / "devpi" / "defaults" / "main.yml").read_text())
    assert "vault_devpi_root_password" in defaults["devpi_root_password"]


def test_the_host_turns_nesting_off_for_every_vm():
    """The second lock behind the team VMs' CPU type (docs/07-security.md)."""
    tasks = yaml.safe_load((ANSIBLE / "roles/host/host_network/tasks/main.yml").read_text())
    task = next(t for t in tasks if t["name"] == "Turn off nested virtualisation")
    content = task["ansible.builtin.copy"]["content"]
    assert "options kvm_intel nested=0" in content and "options kvm_amd nested=0" in content


def test_the_host_routes_only_the_gateways_to_the_llm_endpoint(render, tmp_path, infrastructure):
    """The one forward from an untrusted network to the WAN: the gateways' own addresses, one
    destination, TCP 443. It does not depend on the internet window."""
    require("nft")
    llm = yaml.safe_load((ANSIBLE / "group_vars" / "all.yml").read_text())["llm_access_ip"]
    text = render("ansible/roles/host/host_network", "worms.nft.j2")
    lines = text.splitlines()

    routed = [line.strip() for line in lines if f"ip daddr {llm}" in line and "accept" in line and "oifname" in line]
    assert len(routed) == 2
    assert all(line.endswith('tcp dport 443 counter accept comment "LLM endpoint"') for line in routed)
    assert f"ip saddr {infrastructure['management_ips']['sandbox_gw']} ip daddr" in routed[0]
    assert "ip saddr & 0.0.0.255 == 0.0.0.2 " in routed[1]  # 10.6.<team>.2, not a VM's .11-.13
    nat = [line.strip() for line in lines if "masquerade" in line and llm in line]
    assert len(nat) == 1 and f"ip daddr {llm} tcp dport 443 masquerade" in nat[0]

    # Everything else that leaves through the WAN is still behind the empty gate.
    assert [line for line in lines if 'oifname "vmbr0"' in line and llm not in line] == []

    # The bridge layer: this address and port in both directions, nothing wider.
    bridge = text.split("table bridge worms_bridge {", 1)[1]
    for chain in ("sandbox", "devbox"):
        body = bridge.split(f"chain {chain} {{", 1)[1].split("\n  }", 1)[0]
        mine = [line.strip() for line in body.splitlines() if llm in line]
        assert len(mine) == 3, chain
        assert mine[0].endswith("tcp sport 443 accept") and mine[1].endswith("counter drop") and mine[2].endswith("tcp dport 443 accept")
        assert f"@{chain}_syn" in mine[1]  # under the VM's usual limit
        # Before the rules that drop every other outside address.
        assert body.index(mine[2]) < body.index("ip daddr != {")

    path = tmp_path / "worms.nft"
    path.write_text(text)
    proc = subprocess.run(["nft", "-c", "-f", str(path)], capture_output=True, text=True)
    if proc.returncode != 0:
        errors = [line for line in proc.stderr.splitlines() if "Error:" in line]
        if errors and all("Operation not supported" in e or "Permission denied" in e for e in errors):
            pytest.skip("this kernel cannot check the bridge family (nft -c): " + errors[0])
    assert proc.returncode == 0, proc.stderr


def test_a_gateway_without_its_route_to_the_llm_endpoint_is_not_silent():
    tasks = (ANSIBLE / "roles" / "applications" / "untrusted_gateway" / "tasks" / "main.yml").read_text()
    assert "ip route show {{ llm_access_ip }}" in tasks and "failed_when: \"'via' not in" in tasks


def test_host_firewall_publishes_the_devbox_ssh_gateway(render, tmp_path):
    """With the devbox SSH gateway published, the host DNATs teams to it and
    SNATs that same connection to its own fabric address, so the gateway sees
    only the host as the SSH source -- a devbox VM on vmbr7 cannot pose as a
    team to it (docs/07-security.md, devbox isolation)."""
    require("nft")
    inventory = yaml.safe_load((ANSIBLE / "inventory.yml").read_text())
    assert inventory["all"]["children"]["proxmox_host"]["hosts"]["proxmox.local"]["host_publish_ssh_gateway"] is True
    path = tmp_path / "worms.nft"
    # Production's ports (group_vars/all.yml, worms_environments: worms).
    text = render("ansible/roles/host/host_network", "worms.nft.j2", host_publish_ssh_gateway=True, ssh_gateway_public_port=22)
    # From the WAN, only 22 is forwarded (the host's own sshd is on 2222), and only to the gateway's SSH port.
    assert 'iifname "vmbr0" fib daddr type local tcp dport 22 dnat ip to 10.7.0.2:22' in text
    from_wan = [line for line in text.splitlines() if "10.7.0.2" in line and 'iifname "vmbr0"' in line]
    assert len(from_wan) == 2 and 'oifname "vmbr7" ip daddr 10.7.0.2 tcp dport 22 ct status dnat accept' in from_wan[0]
    path.write_text(text)
    # Assert the rendered rules first (runs on every kernel): teams are DNATed
    # in, then that same connection is SNATed (masqueraded) to the host.
    assert "dnat ip to 10.7.0.2:22" in text
    assert 'oifname "vmbr7" ip daddr 10.7.0.2 tcp dport 22 ct status dnat masquerade' in text
    proc = subprocess.run(["nft", "-c", "-f", str(path)], capture_output=True, text=True)
    if proc.returncode != 0:
        errors = [line for line in proc.stderr.splitlines() if "Error:" in line]
        if errors and all("Operation not supported" in e or "Permission denied" in e for e in errors):
            pytest.skip("this kernel cannot check the bridge family (nft -c): " + errors[0])
    assert proc.returncode == 0, proc.stderr


@pytest.mark.parametrize(
    "role, template, extra",
    [
        ("ansible/roles/host/host_network", "worms-mirror.sh.j2", {}),
        ("ansible/roles/host/host_network", "worms-firewall-watchdog.sh.j2", {}),
        (MONITOR, "worms-capture-iface.sh.j2", MONITOR_VARS),
    ],
)
def test_shell_scripts(render, tmp_path, role, template, extra):
    script = tmp_path / "script.sh"
    script.write_text(render(role, template, **extra))
    subprocess.run(["bash", "-n", str(script)], check=True)
    if shutil.which("shellcheck"):
        proc = subprocess.run(["shellcheck", "-S", "warning", "-s", "bash", str(script)], capture_output=True, text=True)
        assert proc.returncode == 0, proc.stdout


@pytest.mark.parametrize("flag, expected", [(True, 1), (False, 0)])
def test_the_watchdog_stops_team_vms_while_internet_access_is_allowed(render, tmp_path, flag, expected):
    """The build shuts the devboxes down for the internet window; one started anyway is stopped."""
    flag_file = tmp_path / "internet-allowed"
    if flag:
        flag_file.write_text("allowed\n")
    script = tmp_path / "watchdog.sh"
    # A stub for worms-audit: run on the host, the real one would record this fake stop in the
    # live event tables (it did once, on 2026-11-06).
    audit = tmp_path / "worms-audit"
    audit.write_text(f'#!/bin/sh\necho "$@" >> {tmp_path}/audit.log\n')
    audit.chmod(0o755)
    fw_dir = tmp_path / "firewall"
    fw_dir.mkdir()
    script.write_text(render("ansible/roles/host/host_network", "worms-firewall-watchdog.sh.j2", host_fw_config_dir=str(fw_dir),
                             host_internet_flag=str(flag_file), host_audit_command=str(audit)))  # fmt: skip
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    vms = '[{"vmid": 116, "pool": "devbox", "status": "running"}, {"vmid": 111, "pool": "ephemeral", "status": "running"}]'
    fakes = {
        "pvesh": f"echo '{vms}'",
        "qm": f'echo "$@" >> {tmp_path}/qm.log',
        "nft": "echo 'iifname tap116i0 accept'",  # every table there, rules for the VM
        "systemctl": "exit 0",
        "logger": "exit 0",
    }
    for name, body in fakes.items():
        (bin_dir / name).write_text(f"#!/bin/sh\n{body}\n")
        (bin_dir / name).chmod(0o755)
    proc = subprocess.run(["bash", str(script)], env={**os.environ, "PATH": f"{bin_dir}:{os.environ['PATH']}"}, capture_output=True, text=True)
    assert proc.returncode == expected, proc.stderr
    stopped = (tmp_path / "qm.log").read_text().split("\n") if (tmp_path / "qm.log").exists() else []
    assert [line for line in stopped if line] == (["stop 116 --skiplock 1"] if flag else [])
    recorded = (tmp_path / "audit.log").read_text() if (tmp_path / "audit.log").exists() else ""
    assert recorded.startswith("event watchdog_stopped") if flag else recorded == ""
    if flag:
        return
    env = {**os.environ, "PATH": f"{bin_dir}:{os.environ['PATH']}"}
    # A VM without rules is stopped, unless its firewall configuration has only just been written
    # (proxmox-firewall compiles it a few seconds later): then it is looked at on the next run.
    (bin_dir / "nft").write_text("#!/bin/sh\necho 'no rules for any VM'\n")
    (fw_dir / "116.fw").write_text("[OPTIONS]\nenable: 1\n")
    assert subprocess.run(["bash", str(script)], env=env, capture_output=True, text=True).returncode == 0
    assert not (tmp_path / "qm.log").exists()
    os.utime(fw_dir / "116.fw", (0, 0))
    assert subprocess.run(["bash", str(script)], env=env, capture_output=True, text=True).returncode == 1
    assert (tmp_path / "qm.log").read_text().split() == ["stop", "116", "--skiplock", "1"]
    # VMs that cannot be listed: nothing was checked, so the unit fails (and stops nothing).
    (tmp_path / "qm.log").unlink()
    (bin_dir / "pvesh").write_text("#!/bin/sh\nexit 2\n")
    assert subprocess.run(["bash", str(script)], env=env, capture_output=True, text=True).returncode == 1
    assert not (tmp_path / "qm.log").exists()


@pytest.mark.parametrize(
    "template",
    ["zeek.service.j2", "zeek-shipper.service.j2", "worms-capture-iface.service.j2",
     "zeek-archive-cleanup.service.j2", "zeek-archive-cleanup.timer.j2"],
)  # fmt: skip
def test_monitor_units(render, tmp_path, template):
    unit = tmp_path / template.removesuffix(".j2")
    unit.write_text(render(MONITOR, template, **MONITOR_VARS))
    if shutil.which("systemd-analyze"):
        proc = subprocess.run(["systemd-analyze", "verify", "--man=no", str(unit)], capture_output=True, text=True)
        # Missing binaries (zeek is not installed here) are expected.
        problems = [line for line in proc.stderr.splitlines() if "not found" not in line.lower() and "is not executable" not in line]
        assert not [p for p in problems if "Unknown" in p or "Invalid" in p], proc.stderr


def test_zeek_unit_is_contained(render):
    unit = render(MONITOR, "zeek.service.j2", **MONITOR_VARS)
    assert "User=zeek" in unit and "IPAddressDeny=any" in unit
    assert "CapabilityBoundingSet=CAP_NET_RAW CAP_NET_ADMIN" in unit
    assert "-i ens20" in unit


def test_zeek_can_rotate_its_logs(render):
    """Each ReadWritePaths entry is its own bind mount, and Zeek rotates by rename().
    With the log and archive directories listed apart, the first rotation failed with
    EXDEV and ended every log writer, while the service stayed active."""
    unit = render(MONITOR, "zeek.service.j2", **MONITOR_VARS)
    defaults = yaml.safe_load((ANSIBLE / "roles/applications/network_monitor/defaults/main.yml").read_text())
    data_dir = defaults["network_monitor_data_dir"]
    log_dir, archive_dir = (
        Path(defaults[key].replace("{{ network_monitor_data_dir }}", data_dir))
        for key in ("network_monitor_log_dir", "network_monitor_archive_dir")
    )
    assert log_dir.parent == archive_dir.parent
    lines = [line.removeprefix("ReadWritePaths=") for line in unit.splitlines() if line.startswith("ReadWritePaths=")]
    assert lines == [str(log_dir.parent)]


def test_shipper_unit_reaches_only_the_database(render):
    unit = render(MONITOR, "zeek-shipper.service.j2", **MONITOR_VARS)
    assert "IPAddressDeny=any" in unit and "IPAddressAllow=10.11.0.16/32" in unit
    assert "User=zeek-shipper" in unit and "CapabilityBoundingSet=\n" in unit


def test_shipper_env(render):
    env = render(MONITOR, "zeek-shipper.env.j2", **MONITOR_VARS)
    assert "DB_SSLMODE=verify-full" in env and "DB_USER=dbuser_network_monitor" in env
    assert "EVENT_LOGS=dns,http,ssl" in env


def test_zeek_config(render):
    config = render(MONITOR, "local.zeek.j2", **MONITOR_VARS)
    assert "@load policy/tuning/json-logs" in config
    assert "redef Site::local_nets += { 10.64.0.0/10, 10.2.0.0/24 };" in config
    assert 'redef Log::default_rotation_dir = "/var/lib/zeek/archive";' in config
    zeek = shutil.which("zeek") or ("/opt/zeek/bin/zeek" if Path("/opt/zeek/bin/zeek").exists() else None)
    if zeek:
        path = Path(os.environ.get("TMPDIR", "/tmp")) / "worms-local.zeek"
        path.write_text(config)
        subprocess.run([zeek, "--parse-only", str(path)], check=True)


NGINX_DJANGO = "ansible/roles/web/nginx_tls_django"


def test_dashboard_nginx_rate_limits_the_team_api(render):
    """The team API (docs/08-user-guide.md) is rate-limited by nginx per client
    address and per token, GET only, before Django -- on the dashboard only."""
    dashboard = yaml.safe_load((REPO / "ansible" / "group_vars" / "dashboard.yml").read_text())
    orchestrator = yaml.safe_load((REPO / "ansible" / "group_vars" / "orchestrator.yml").read_text())
    assert dashboard.get("nginx_team_api") is True
    assert not orchestrator.get("nginx_team_api")

    conf = render(NGINX_DJANGO, "worms-tls.conf.j2", nginx_team_api=True, tls_dns_name="dashboard.worms.internal")
    assert "limit_req_zone $binary_remote_addr zone=team_api_ip:10m rate=5r/s;" in conf
    assert "limit_req_zone $http_authorization zone=team_api_token:10m rate=3r/s;" in conf
    api = conf[conf.index("location /api/"):conf.index("location / {")]
    for directive in ("limit_except GET", "limit_req zone=team_api_ip", "limit_req zone=team_api_token",
                      "limit_conn team_api_conn", "limit_req_status 429", "proxy_read_timeout 15s"):
        assert directive in api, directive

    off = render(NGINX_DJANGO, "worms-tls.conf.j2", tls_dns_name="orchestrator.worms.internal")
    assert "limit_req" not in off and "location /api/" not in off and "location / {" in off


def test_dashboard_nginx_limits_sign_ins(render, tmp_path):
    """The staff pages are on the public dashboard: sign-in POSTs are limited
    per client address (password guessing), page views are not."""
    dashboard = yaml.safe_load((REPO / "ansible" / "group_vars" / "dashboard.yml").read_text())
    orchestrator = yaml.safe_load((REPO / "ansible" / "group_vars" / "orchestrator.yml").read_text())
    assert dashboard.get("nginx_login_rate") and not orchestrator.get("nginx_login_rate")

    conf = render(NGINX_DJANGO, "worms-tls.conf.j2", nginx_login_rate="10r/m", tls_dns_name="dashboard.worms.internal")
    assert "map $request_method $worms_login_key {" in conf
    assert re.search(r"POST\s+\$binary_remote_addr;\s+default\s+\"\";", conf)
    assert "limit_req_zone $worms_login_key zone=login:10m rate=10r/m;" in conf
    login = conf[conf.index("location = /login/"):]
    login = login[:login.index("}")]
    assert "limit_req zone=login burst=5 nodelay;" in login and "limit_req_status 429;" in login
    assert "proxy_set_header Host $http_host;" in login

    off = render(NGINX_DJANGO, "worms-tls.conf.j2", tls_dns_name="orchestrator.worms.internal")
    assert "zone=login" not in off and "location = /login/" not in off


def test_sandbox_api_nginx_limits_are_per_source(render):
    """The sandbox API's nginx limits are keyed on the source address (the SNAT
    gateway), so one team's devbox-gw cannot spend the round's (sandbox-gw's) or
    another team's budget (docs/07-security.md, S5)."""
    conf = render("ansible/roles/applications/sandbox_api", "nginx-site.j2", tls_dns_name="scoring.worms.internal")
    assert "limit_req_zone $binary_remote_addr zone=sandbox_api_req" in conf
    assert "limit_conn_zone $binary_remote_addr zone=sandbox_api_conn" in conf
    assert "$server_name zone=sandbox_api" not in conf  # not a single global budget


def test_orchestrator_power_acl_covers_user_and_token():
    """A privilege-separated Proxmox token gets the intersection of its own
    and its user's ACL: granting the token alone would give it nothing."""
    tasks = yaml.safe_load((REPO / "ansible" / "roles" / "host" / "round_agent" / "tasks" / "main.yml").read_text())
    grant = next(t for t in tasks if "acl modify" in str(t.get("ansible.builtin.command", {}).get("cmd", "")))
    cmd = grant["ansible.builtin.command"]["cmd"]
    assert "/pool/{{ round_agent_sandbox_pool }}" in cmd
    assert "-users '{{ proxmox_api_user }}'" in cmd and "-tokens '{{ round_agent_power_token }}'" in cmd


def test_django_nginx_forwards_the_host_with_its_port(render):
    """Django's CSRF check compares Origin (https://name:port) with the Host it
    receives; `$host` drops the port and broke every login through a forwarded
    port (tests/test_dashboard_login.py)."""
    for api in (True, False):
        conf = render(NGINX_DJANGO, "worms-tls.conf.j2", nginx_team_api=api, tls_dns_name="dashboard.worms.internal")
        hosts = [line.strip() for line in conf.splitlines() if "proxy_set_header Host" in line]
        assert hosts and all(line == "proxy_set_header Host $http_host;" for line in hosts), hosts
        assert conf.count("proxy_pass ") == len(hosts)  # every location forwards it


# --- the configure sequence (static; before/after guard for refactorings) ---

# Roles every host gets from the configure sequence, and the sequence itself.
CONFIGURE = ["Site.yml", "SetupRoundAgent.yml"]
TLS_WEB = ["ca_distribute", "nginx_tls"]
ROLES = {
    "proxmox_host": ["round_agent"],
    "localhost": ["ca_create"],
    "database": ["ca_distribute", "setup_db_base", "setup_db_permissions", "auditd"],
    "dashboard": [*TLS_WEB, "nginx_tls_django", "django_app", "auditd"],
    "orchestrator": [*TLS_WEB, "nginx_tls_django", "django_app", "auditd"],
    "scoring": [*TLS_WEB, "sandbox_api", "auditd"],
    "logging": [*TLS_WEB, "sandbox_api", "auditd"],
    "monitor": ["ca_distribute", "network_monitor", "auditd"],
    "dns": ["setup_dns", "auditd"],
    "syslog": ["syslog_server", "auditd"],
    **{pi: ["apt_client", pi, "auditd"] for pi in ("apt_cache", "devpi", "docker_registry", "manpages", "ntp",
                                                   "cve_search", "wikipedia")},
}  # fmt: skip
# Every VM first gets apt_updates, the host's clock and sshd on its management address, and last
# the size limit of its logs.
for _vm in set(ROLES) - {"proxmox_host", "localhost"}:
    ROLES[_vm] = ["apt_updates", "timesync", "sshd_listen", *ROLES[_vm], "log_limits"]


def test_configure_sequence_is_unchanged():
    from ansible_static import configure_playbooks

    assert configure_playbooks() == CONFIGURE
    # With strategy free, any_errors_fatal does not hold, and the next play would run on the VMs that
    # did not fail: so the phase after the parallel one stops at once when any VM fell out.
    parallel, after = yaml.safe_load((ANSIBLE / "Site.yml").read_text())[2:4]
    assert parallel["strategy"] == "free" and parallel["hosts"] == after["hosts"] and after["any_errors_fatal"] is True
    assert after["tasks"][0]["when"] == "ansible_play_hosts_all | difference(ansible_play_hosts) | length > 0"


@pytest.mark.parametrize("host", sorted(ROLES))
def test_every_host_gets_its_roles(host):
    from ansible_static import groups_of, play_roles, plays

    groups = {"localhost"} if host == "localhost" else groups_of(host)
    roles = list(dict.fromkeys(role for _playbook, play in plays(groups) for role in play_roles(play, groups)))
    assert sorted(roles) == sorted(ROLES[host])


def test_plays_still_wait_for_cloud_init():
    """Every VM's first phase of Site.yml waits for SSH, then cloud-init, before it gathers facts and
    gets its roles (a VM rebuilt later, e.g. by `worms apply`, may still be in its first boot); once
    a VM, not in every play as before."""
    phases = yaml.safe_load((ANSIBLE / "Site.yml").read_text())
    for play in phases[1:3]:  # DNS, then every other VM
        names = [task.get("name") for task in play["tasks"]]
        assert names[:3] == ["Wait for SSH", "Wait for cloud-init", "Gather facts"], play["name"]
        assert play["gather_facts"] is False
    assert "'dns_hosts' not in group_names" in str(phases[2]["tasks"][1]["when"])  # it waited in phase 2


@pytest.mark.parametrize("playbook", ["SetupSSHGateway.yml", "SetupDevbox.yml", "SetupSandbox.yml"])
def test_a_vm_just_built_gets_time_to_boot(playbook):
    """These run right after `tofu apply`, outside WaitForVMs.yml. Gathering facts
    needs SSH, so a VM still in its first boot would fail the play as unreachable
    before the wait for cloud-init. First boot took 3 minutes in a live build."""
    wait, *configure = yaml.safe_load((ANSIBLE / playbook).read_text()) or []
    assert wait["gather_facts"] is False
    assert "ansible.builtin.wait_for_connection" in wait["tasks"][0]
    for play in configure:
        assert play["hosts"] in wait["hosts"].split(":")
        assert play["any_errors_fatal"] == wait["any_errors_fatal"]


@pytest.mark.parametrize(
    "playbook, gateways, vms",
    [("SetupDevbox.yml", "devbox_gw", "devbox"), ("SetupSandbox.yml", "sandbox_gw", "sandbox")],
)
def test_untrusted_gateways_get_their_rules_before_their_vms_need_them(playbook, gateways, vms):
    """The cloud image has no nftables, so without this a gateway has no NAT and
    no filter: its VMs reach nothing, not even DNS, and apt hangs on them."""
    plays = [p for p in yaml.safe_load((ANSIBLE / playbook).read_text()) if p.get("roles")]
    assert [p["hosts"] for p in plays] == [gateways, vms]
    gateway_roles, vm_roles = ([r["role"] for r in p["roles"]] for p in plays)
    assert gateway_roles == ["apt_client", "ntp_client", "untrusted_gateway"]
    assert "apt_client" in vm_roles and "ntp_client" in vm_roles


def test_untrusted_vms_use_the_private_internet_for_packages():
    inventory = yaml.safe_load((ANSIBLE / "inventory.yml").read_text())
    untrusted = inventory["all"]["children"]["untrusted"]["children"]
    assert set(untrusted) == {"sandbox", "sandbox_gw", "devbox", "devbox_gw"}
    settings = yaml.safe_load((ANSIBLE / "group_vars" / "untrusted.yml").read_text())
    # Not left to `groups['apt_cache']`: the round agent's inventory lacks that group.
    assert settings["apt_client_use_cache"] is True and settings["apt_client_refresh_offline"] is True
    # By name: the address stays one place, and apt's output says what it is talking to.
    assert settings["apt_client_cache_host"] == "apt-cache.worms.internal"
    # The cache does not hold the backports index: fatal for Ansible's apt module.
    assert "backports" not in settings["apt_client_suites"]


def test_clients_of_the_offline_cache_accept_an_index_older_than_its_valid_until():
    """trixie-updates and -security expire 7 days after the last internet window;
    the offline cache cannot refresh them, so without this every devbox build,
    reset and key change fails from day 8 (`apt update`: "Release file ... is expired")."""
    tasks = yaml.safe_load((ANSIBLE / "roles" / "private_internet" / "apt_client" / "tasks" / "main.yml").read_text())
    names = [t["name"] for t in tasks]
    conf = next(t for t in tasks if t.get("ansible.builtin.copy", {}).get("dest") == "/etc/apt/apt.conf.d/99worms-offline-cache")
    assert 'Acquire::Check-Valid-Until "false";' in conf["ansible.builtin.copy"]["content"]
    assert conf["when"] == "apt_client_use_cache | bool"
    assert names.index(conf["name"]) < names.index("Refresh the package index from the new sources")


def test_only_sandbox_and_devbox_vms_use_the_apt_cache():
    """Untrusted VMs resolve the cache's name. Every other VM, the private-internet ones (the
    cache's own) first of all, fetches from the Debian mirrors, while the internet is open."""
    records = yaml.safe_load((ANSIBLE / "group_vars" / "dns.yml").read_text())
    names = [record["name"] for key in records if isinstance(records[key], list) for record in records[key] if isinstance(record, dict) and "name" in record]
    assert "apt-cache.worms.internal" in names
    defaults = yaml.safe_load((ANSIBLE / "roles/private_internet/apt_client/defaults/main.yml").read_text())
    assert defaults["apt_client_use_cache"] is False
    tasks = yaml.safe_load((ANSIBLE / "Site.yml").read_text())[2]["tasks"]
    included = [((t.get("vars") or {}).get("worms_role"), t.get("when")) for t in tasks]
    assert included.index(("apt_client", "'private_internet' in group_names")) < included.index(("apt_cache", "'apt_cache_hosts' in group_names"))


def test_the_cache_is_filled_with_what_untrusted_vms_install():
    """With the internet closed the cache serves only what it already holds."""
    roles = ANSIBLE / "roles"
    seed = yaml.safe_load((roles / "private_internet/apt_cache/defaults/main.yml").read_text())["apt_cache_seed_packages"]
    wanted = yaml.safe_load((roles / "applications/devbox/defaults/main.yml").read_text())["devbox_packages"]
    assert {"nftables", *wanted} <= set(seed)
    plays = yaml.safe_load((ANSIBLE / "Site.yml").read_text())
    seeding = [t for p in plays for t in p.get("tasks", []) if (t.get("vars") or {}).get("worms_part") == "seed"]
    assert [t["when"] for t in seeding] == ["'apt_cache_hosts' in group_names and internet_enabled | bool"]


def test_a_new_gateway_gets_as_far_as_installing_nftables():
    """The image has no nftables. A runcmd using it left cloud-init in `error`, which stopped
    SetupDevbox.yml before the role that installs it, on every freshly built gateway."""
    stacks = ANSIBLE.parent / "opentofu" / "stacks"
    for template in (stacks / "devbox/templates/devbox-gw.tftpl", stacks / "sandbox/templates/sandbox-gw.tftpl"):
        text = template.read_text()
        assert "path: /etc/nftables.conf" in text, template
        commands = text.split("\nruncmd:\n")[1]
        assert "nft" not in commands, template
    for playbook in ("SetupDevbox.yml", "SetupSandbox.yml"):
        gateway_play = next(p for p in yaml.safe_load((ANSIBLE / playbook).read_text()) if "untrusted_gateway" in str(p.get("roles")))
        # A real cloud-init failure must still stop the play.
        assert "[0, 2]" in str(gateway_play["pre_tasks"])


def test_the_pip_mirror_is_filled_while_the_internet_is_open():
    """devpi was empty after `make`, so every `pip install` on a devbox failed."""
    role = ANSIBLE / "roles/private_internet/devpi"
    assert yaml.safe_load((role / "defaults/main.yml").read_text())["devpi_seed_packages"]
    tasks = yaml.safe_load((role / "tasks/main.yml").read_text())
    seeding = [t for t in tasks if t.get("ansible.builtin.include_tasks") == "seed.yml"]
    assert [t["when"] for t in seeding] == ["internet_enabled | bool"]
    # After the wait for devpi and the password step: it needs the server running.
    assert tasks[-1] is seeding[0]
    # Without it, devpi tries to fetch PyPI's whole project list within a 5-second
    # timeout, and answers "does not exist" for every project.
    patch = next(t for t in tasks if t.get("ansible.builtin.uri", {}).get("method") == "PATCH" and t["ansible.builtin.uri"]["url"].endswith("/root/pypi"))
    assert patch["ansible.builtin.uri"]["body"] == ["mirror_no_project_list=True"]
    assert tasks.index(patch) < tasks.index(seeding[0])


def test_a_plain_pip_install_works_on_a_devbox():
    """Debian's pip refuses to install anything without this, before it asks the index."""
    tasks = yaml.safe_load((ANSIBLE / "roles/applications/devbox/tasks/main.yml").read_text())
    pip_conf = next(t for t in tasks if t.get("ansible.builtin.copy", {}).get("dest") == "/etc/pip.conf")
    assert "break-system-packages = true" in pip_conf["ansible.builtin.copy"]["content"]


# --- speed (ansible.cfg, apt) --------------------------------------------------


def test_speed_settings():
    cfg = configparser.ConfigParser(interpolation=None)
    cfg.read(ANSIBLE / "ansible.cfg")
    defaults, ssh = cfg["defaults"], cfg["ssh_connection"]
    assert int(defaults["forks"]) >= 16
    assert defaults["gathering"] == "smart" and defaults["fact_caching"] == "jsonfile"
    assert defaults["fact_caching_connection"] == ".facts"
    assert ".facts/" in (ANSIBLE / ".gitignore").read_text()
    assert ssh["pipelining"] == "true" and "ControlPersist=10m" in ssh["ssh_args"]


def test_synchronize_tasks_use_the_connections_ssh_args():
    """ansible.posix.synchronize spawns its own rsync->ssh, which ignores the
    connection's ssh args unless use_ssh_args is set. The VMs are reached
    through the host (ProxyJump) with the WORMS key in a private agent
    (IdentityAgent=$WORMS_SSH_AUTH_SOCK); without use_ssh_args rsync falls back
    to default keys and fails with "Permission denied (publickey)". Every
    synchronize task must opt in, so a sync against a jumped host keeps working.

    And every free-form shell or command task must split: Ansible parses its text for quotes and
    Jinja when it loads the task, which for an included role is in the middle of a run. An
    apostrophe in a shell comment stopped every VM's configuration on 2026-11-22.
    """
    from ansible.parsing.splitter import split_args

    found = 0
    for path in (ANSIBLE / "roles").rglob("*.yml"):
        for task in yaml.safe_load(path.read_text()) or []:
            if not isinstance(task, dict):
                continue
            for module in ("ansible.builtin.shell", "shell", "ansible.builtin.command", "command"):
                if isinstance(task.get(module), str):
                    split_args(task[module])  # raises on an unbalanced quote or Jinja block
            sync = task.get("ansible.posix.synchronize") or task.get("synchronize")
            if isinstance(sync, dict):
                found += 1
                assert sync.get("use_ssh_args") is True, (
                    f"{path.relative_to(ANSIBLE)}: {task.get('name')} must set use_ssh_args: true"
                )
    assert found >= 2, "expected the django_app and round_agent synchronize tasks"


def test_apt_refreshes_its_index_at_most_hourly():
    """apt-get update on every run costs seconds per host and task; each apt
    task that refreshes the index says how old it may be."""
    for path in (ANSIBLE / "roles").rglob("*.yml"):
        for task in yaml.safe_load(path.read_text()) or []:
            if not isinstance(task, dict):
                continue
            apt = task.get("ansible.builtin.apt") or task.get("apt")
            if isinstance(apt, dict) and apt.get("update_cache") not in (None, False):
                assert "cache_valid_time" in apt, f"{path.relative_to(ANSIBLE)}: {task.get('name')}"


def test_apt_does_not_refresh_its_index_offline():
    """In the apt module cache_valid_time turns update_cache on, whatever
    update_cache says. A task that refreshes only while internet access is
    allowed must make cache_valid_time conditional too, or it tries the internet
    offline, and fails, once its index is an hour old."""
    for path in (ANSIBLE / "roles").rglob("*.yml"):
        for task in yaml.safe_load(path.read_text()) or []:
            if not isinstance(task, dict):
                continue
            apt = task.get("ansible.builtin.apt") or task.get("apt")
            if isinstance(apt, dict) and "internet_enabled" in str(apt.get("update_cache")):
                assert "internet_enabled" in str(apt.get("cache_valid_time")), f"{path.relative_to(ANSIBLE)}: {task.get('name')}"


def test_orchestrator_verifies_the_proxmox_api_with_both_tokens():
    """PVE's certificate names the host, not its address on the core bridge, and
    is issued by PVE's own CA. So the orchestrator connects by the host's name
    with that CA, for the power token as well as the read-only one."""
    import sys

    pytest.importorskip("django")
    env = dict(
        os.environ,
        PRODUCTION="1",
        DJANGO_SETTINGS_MODULE="config.settings.orchestrator",
        DJANGO_SECRET_KEY="test",
        DJANGO_ALLOWED_HOSTS="localhost",
        DB_MIGRATOR_USER="x", DB_MIGRATOR_PASSWORD="x", DB_USER="x", DB_PASSWORD="x",
        DB_HOST="x", DB_NAME="x",
        PROXMOX_HOST="x", PROXMOX_USER="x", PROXMOX_TOKEN_NAME="x", PROXMOX_TOKEN_VALUE="x",
        PROXMOX_CA_BUNDLE="/some/ca.pem",
        PYTHONPATH=str(REPO / "projects" / "dashboard"),
    )  # fmt: skip
    proc = subprocess.run(
        [sys.executable, "-c",
         "import config.settings.orchestrator as s; print(s.PROXMOX['verify_ssl'], s.PROXMOX_READONLY['verify_ssl'])"],
        env=env, capture_output=True, text=True,
    )  # fmt: skip
    assert proc.returncode == 0, proc.stderr
    assert proc.stdout.split()[-2:] == ["/some/ca.pem", "/some/ca.pem"]
    orchestrator = yaml.safe_load((ANSIBLE / "group_vars" / "orchestrator.yml").read_text())
    assert orchestrator["django_extra_env"]["PROXMOX_HOST"] == "{{ proxmox.node }}"
    assert "PROXMOX_CA_BUNDLE" in orchestrator["django_extra_env"]


def test_the_agents_workspace_does_not_look_for_a_vault_key():
    """The workspace holds no vault, by design, but the synced ansible.cfg names
    its key, and a missing key fails every playbook there (live, on the first
    devbox build)."""
    tasks = yaml.safe_load((ANSIBLE / "roles" / "host" / "round_agent" / "tasks" / "workspace.yml").read_text())
    names = [t.get("name") for t in tasks]
    sync = names.index("Sync the code")
    fixes = [
        i for i, t in enumerate(tasks)
        if (t.get("ansible.builtin.lineinfile") or {}).get("regexp", "").startswith("^vault_password_file")
        and t["ansible.builtin.lineinfile"].get("state") == "absent"
    ]  # fmt: skip
    assert fixes and fixes[0] > sync
