"""Staff administration on the dashboard (dashboard/views/staff*.py): the
competition, student accounts, teams and rounds -- through the dashboard's
real URLs and middleware, and with the dashboard's own database role and its
real grants (conftest.app_roles / as_role), so a write the role may not make
fails here as it would in production.

Nothing here builds infrastructure: a round is a record the conductor plans
from, devboxes are provisioned on the console.
"""

from __future__ import annotations

import html
import re
from datetime import timedelta

import pytest

from conftest import REPO, as_role
from test_dashboard_login import HOST, login, proxied, site  # noqa: F401 (fixture)

pytest.importorskip("django")

ORIGIN = {"HTTP_ORIGIN": f"https://{HOST}"}


@pytest.fixture
def staff_site(site, app_roles):  # noqa: F811
    """Signed in as the admin; every request below runs as django_dashboard."""
    assert login(site, HOST, f"https://{HOST}").status_code == 302
    with as_role("django_dashboard"):
        yield site


def csrf(client, path="/profile/"):
    page = client.get(path, **proxied(HOST))
    match = re.search(rb'name="csrfmiddlewaretoken" value="([^"]+)"', page.content)
    return match.group(1).decode()


def post(client, path, data=None, files=None, page="/profile/"):
    payload = {**(data or {}), "csrfmiddlewaretoken": csrf(client, page)}
    if files:
        payload.update(files)
    return client.post(path, payload, **ORIGIN, **proxied(HOST))


def get(client, path):
    return client.get(path, **proxied(HOST))


def text(response):
    return html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", response.content.decode())))


def passwords(response):
    return re.findall(r'<td class="secret">([^<]+)</td>', response.content.decode())


def competition():
    from core.models.competition import ApplicationSetting

    return ApplicationSetting.get_current_competition()


# --- access ----------------------------------------------------------------------

STAFF_PAGES = ["/staff/", "/staff/users/", "/staff/teams/", "/staff/rounds/"]


def test_staff_pages_are_for_staff_only(site, app_roles):  # noqa: F811
    from core.models.user import User

    for path in STAFF_PAGES:
        response = get(site, path)
        assert response.status_code == 302 and response["Location"].startswith("/login/"), path
    User.objects.create(username="student")
    site.force_login(User.objects.get(username="student"))
    with as_role("django_dashboard"):
        for path in STAFF_PAGES:
            response = get(site, path)
            assert response.status_code == 302 and response["Location"] == "/", path
        # And no state-changing staff endpoint does anything for them.
        assert post(site, "/staff/teams/", {"name": "sneaky", "max_members": 2}).status_code == 302
    from core.models.team import Team

    assert not Team.objects.filter(name="sneaky").exists()


def test_every_staff_page_renders(staff_site):
    for path in STAFF_PAGES:
        assert get(staff_site, path).status_code == 200, path
    # The old staff round list redirects to the new one.
    assert get(staff_site, "/rounds/")["Location"] == "/staff/rounds/"


# --- the competition -------------------------------------------------------------


def test_registration_window(staff_site):
    from core.models.team import Team

    comp = competition()
    Team.objects.create(name="early", competition=comp)
    bad = post(staff_site, "/staff/", {"name": comp.name, "registration_starts_at": "2030-01-01T10:00"})
    assert bad.status_code == 200 and "Set both registration dates" in text(bad)
    ok = post(staff_site, "/staff/", {
        "name": "WORMS 2030", "registration_starts_at": "2030-01-01T10:00", "registration_ends_at": "2030-01-08T10:00",
    })  # fmt: skip
    assert ok.status_code == 302
    comp.refresh_from_db()
    assert comp.name == "WORMS 2030" and comp.registration_ends_at.day == 8
    # Dev rounds are gone, and so is the page that made their competition.
    assert "Development competition" not in text(get(staff_site, "/staff/"))
    assert post(staff_site, "/staff/competition/development/", page="/staff/").status_code == 404


# --- accounts --------------------------------------------------------------------


def test_create_a_student_shows_the_one_time_password_once(staff_site, site):  # noqa: F811
    from core.models.team import Team
    from core.models.user import User

    team = Team.objects.create(name="red", competition=competition())
    response = post(staff_site, "/staff/users/", {
        "email": "ada@uni.example", "first_name": "Ada", "last_name": "Lovelace", "team": team.pk,
    }, page="/staff/users/")  # fmt: skip
    assert response.status_code == 200
    assert "no-store" in response["Cache-Control"]
    [password] = passwords(response)
    user = User.objects.get(username="ada@uni.example")
    assert user.must_change_password and not user.is_staff and user.check_password(password)
    assert team.users.filter(pk=user.pk).exists()
    # Not on any later page.
    assert password not in get(staff_site, f"/staff/users/{user.uuid}/").content.decode()
    # A second account with the same email (any case) is refused.
    again = post(staff_site, "/staff/users/", {"email": "ADA@uni.example"}, page="/staff/users/")
    assert "already exists" in text(again)

    # The student signs in and must set a password -- as the dashboard role,
    # which may only update the password columns.
    staff_site.logout()
    token = csrf(site, "/login/")
    site.post("/login/", {"username": "ada@uni.example", "password": password, "csrfmiddlewaretoken": token},
              **ORIGIN, **proxied(HOST))  # fmt: skip
    assert get(site, "/profile/")["Location"] == "/change-password/"
    new = "A-much-better-passphrase-42"
    response = post(site, "/change-password/", {"new_password1": new, "new_password2": new}, page="/change-password/")
    assert response.status_code == 302 and response["Location"] == "/profile/"
    user.refresh_from_db()
    assert user.check_password(new) and not user.must_change_password


def test_import_from_a_csv(staff_site):
    from core.models.team import Team
    from core.models.user import User

    Team.objects.create(name="Red", competition=competition(), max_members=1)
    User.objects.create(username="old@uni.example")
    csv_text = (
        "Vorname,Nachname,E-Mail,Team\n"
        "Grace,Hopper,grace@uni.example,red\n"
        "Alan,Turing,alan@uni.example,Red\n"      # Red is full by now
        "Old,Timer,old@uni.example,\n"            # exists: unchanged
        "Nobody,,not-an-email,\n"
        "Konrad,Zuse,zuse@uni.example,Blue\n"     # no such team
    )
    response = post(staff_site, "/staff/users/import/", {"csv_text": csv_text}, page="/staff/users/")
    assert response.status_code == 200
    created = dict(zip(re.findall(r'/staff/users/[0-9a-f-]{36}/">([^<]+)</a></th><td class="secret">',
                                  response.content.decode()), passwords(response)))  # fmt: skip
    assert set(created) == {"grace@uni.example", "alan@uni.example", "zuse@uni.example"}
    page = text(response)
    assert "Red is full" in page and "already has an account" in page
    assert "not an email address" in page and "no team named 'Blue'" in page
    assert User.objects.get(username="grace@uni.example").teams.get().name == "Red"
    assert not User.objects.get(username="alan@uni.example").teams.exists()
    assert all(u.must_change_password for u in User.objects.filter(username__in=created))


def test_reset_deactivate_and_who_manages_whom(staff_site, site):  # noqa: F811
    from core import accounts
    from core.models.user import User

    student = accounts.create_account("stu@uni.example").user
    reset = post(staff_site, f"/staff/users/{student.uuid}/password/", page=f"/staff/users/{student.uuid}/")
    [password] = passwords(reset)
    student.refresh_from_db()
    assert student.check_password(password) and student.must_change_password

    assert post(staff_site, f"/staff/users/{student.uuid}/active/", {"active": "0"}).status_code == 302
    student.refresh_from_db()
    assert not student.is_active
    assert post(staff_site, f"/staff/users/{student.uuid}/active/", {"active": "1"}).status_code == 302
    student.refresh_from_db()
    assert student.is_active

    edit = post(staff_site, f"/staff/users/{student.uuid}/", {"first_name": "Stu", "last_name": "Dent", "email": "s@x.example"},
                page=f"/staff/users/{student.uuid}/")  # fmt: skip
    assert edit.status_code == 302
    student.refresh_from_db()
    assert (student.first_name, student.email, student.username) == ("Stu", "s@x.example", "stu@uni.example")

    # Nobody manages the admin here, and a tutor does not manage other staff.
    admin = User.objects.get(username="admin")
    assert post(staff_site, f"/staff/users/{admin.uuid}/password/").status_code == 404
    with as_role("postgres"):  # staff accounts are made on the console
        tutor = User.objects.create(username="tutor", is_staff=True)
        other = User.objects.create(username="tutor2", is_staff=True)
    site.force_login(tutor)
    assert post(site, f"/staff/users/{other.uuid}/password/").status_code == 404
    assert post(site, f"/staff/users/{student.uuid}/active/", {"active": "0"}).status_code == 302


def test_the_dashboard_role_cannot_make_staff(staff_site):
    """Even with direct SQL, the dashboard's role creates student accounts
    only (a trigger) and cannot promote one (no is_staff/is_superuser grant)."""
    from django.db import connection, transaction
    from django.db.utils import ProgrammingError

    from core.models.user import User

    with pytest.raises(ProgrammingError):
        with transaction.atomic():
            User.objects.create(username="sneaky-staff", is_staff=True)
    with pytest.raises(ProgrammingError):
        with transaction.atomic():
            User.objects.create(username="sneaky-root", is_superuser=True)
    User.objects.create(username="plain")
    with pytest.raises(ProgrammingError):
        with transaction.atomic(), connection.cursor() as cur:
            cur.execute("UPDATE users SET is_staff = true WHERE username = 'plain'")


# --- teams -----------------------------------------------------------------------


def test_teams_and_members(staff_site, monkeypatch):
    from core.models.devbox import Devbox, DevboxSSHKey
    from core.models.team import Team
    from core.models.user import User
    from dashboard import orchestrator_client

    calls = []
    monkeypatch.setattr(orchestrator_client, "post", lambda path, timeout=15: calls.append(path) or {})
    response = post(staff_site, "/staff/teams/", {"name": "Neural Net", "max_members": 2}, page="/staff/teams/")
    assert response.status_code == 302
    team = Team.objects.get(name="Neural Net")
    # Creating a team builds no infrastructure: the console provisions devboxes.
    assert calls == [] and not Devbox.objects.filter(team=team).exists()
    assert "worms apply devbox" in text(get(staff_site, "/staff/teams/"))
    dup = post(staff_site, "/staff/teams/", {"name": "neural net", "max_members": 2}, page="/staff/teams/")
    assert "already exists" in text(dup)

    a, b, c = (User.objects.create(username=n) for n in ("a", "b", "c"))
    for user in (a, b):
        assert post(staff_site, f"/staff/teams/{team.uuid}/members/", {"user": user.pk}).status_code == 302
    post(staff_site, f"/staff/teams/{team.uuid}/members/", {"user": c.pk})
    assert set(team.users.values_list("username", flat=True)) == {"a", "b"}  # full at 2

    resize = post(staff_site, f"/staff/teams/{team.uuid}/", {"name": "Neural Net", "max_members": 1})
    assert "already has 2 members" in text(resize)
    assert post(staff_site, f"/staff/teams/{team.uuid}/", {"name": "Neuro", "max_members": 3}).status_code == 302
    team.refresh_from_db()
    assert (team.name, team.max_members) == ("Neuro", 3)

    # Removing a member removes the devbox keys they registered and re-pushes the rest.
    with as_role("postgres"):  # devboxes are the orchestrator's
        Devbox.objects.create(team=team, index=7)
    DevboxSSHKey.objects.create(team=team, name="k", public_key="ssh-ed25519 AAAA b@x", created_by=b)
    assert post(staff_site, f"/staff/teams/{team.uuid}/members/{b.uuid}/remove/").status_code == 302
    assert not team.users.filter(pk=b.pk).exists() and not DevboxSSHKey.objects.filter(created_by=b).exists()
    assert calls == [f"/devbox/{team.uuid}/reconfigure/"]

    # A user moved between teams on their page.
    other = Team.objects.create(name="Other", competition=team.competition)
    assert post(staff_site, f"/staff/users/{a.uuid}/team/", {"team": other.pk}).status_code == 302
    assert list(a.teams.all()) == [other]


def test_delete_only_teams_without_history(staff_site):
    from core.models.team import Team, TeamMembership
    from core.models.user import User
    from core.models.worms import MalwareArtifact, Upload

    member = User.objects.create(username="m")
    empty = Team.objects.create(name="empty", competition=competition())
    TeamMembership.objects.create(team=empty, user=member)
    assert post(staff_site, f"/staff/teams/{empty.uuid}/delete/").status_code == 302
    assert not Team.objects.filter(pk=empty.pk).exists() and User.objects.filter(pk=member.pk).exists()

    kept = Team.objects.create(name="kept", competition=competition())
    TeamMembership.objects.create(team=kept, user=member)
    Upload.objects.create(user=member, team=kept,
                          artifact=MalwareArtifact.objects.create(content_hash="c" * 64, storage_key="k"))
    response = post(staff_site, f"/staff/teams/{kept.uuid}/delete/")
    assert response.status_code == 302 and Team.objects.filter(pk=kept.pk).exists()
    assert kept.users.filter(pk=member.pk).exists()  # nothing half-deleted


def test_delete_refused_by_the_database_keeps_everything(staff_site):
    """Something the page does not list still refers to the team: the foreign
    key refuses the delete at once and the memberships stay."""
    from core.models.team import AccessTokens, Team, TeamMembership
    from core.models.user import User
    from dashboard.views.staff import delete_unreferenced

    user = User.objects.create(username="t")
    team = Team.objects.create(name="tokens", competition=competition())
    TeamMembership.objects.create(team=team, user=user)
    AccessTokens.objects.create(name="x", access_token_hash="h" * 64, team=team, created_by=user)
    assert delete_unreferenced(Team, team.pk) is False
    assert Team.objects.filter(pk=team.pk).exists()


# --- rounds ----------------------------------------------------------------------


def round_data(**overrides):
    from core import clock

    start = clock.now() + timedelta(days=1)
    data = {
        "name": "R1",
        "round_start": start.strftime("%Y-%m-%dT%H:%M"),
        "round_end": (start + timedelta(hours=6)).strftime("%Y-%m-%dT%H:%M"),
        "seed": "", "gameplan": "", "team_duration": 60,
    }  # fmt: skip
    data.update(overrides)
    return data


def valid_gameplan(name="round_one.py", valid=True):
    """A gameplan the orchestrator lists (it writes the table; the dashboard only reads it)."""
    from core.models.rounds import GameplanFile

    with as_role("postgres"):
        GameplanFile.objects.update_or_create(filename=name, defaults={"valid": valid})


def test_dates_are_in_the_viewers_time_zone_and_entered_on_24_hours(staff_site):
    """The browser's zone (the `tz` cookie, enhance.js): a date entered is in it, and the pages say
    dates in it, with its abbreviation. A date-time field is a date picker and a 24-hour HH:MM box
    (a browser's own date-time input shows AM/PM in some locales); one value posted alone, as a
    script sends it, still works. A zone it does not know: UTC."""
    from datetime import timezone as tz

    from core.models.competition import Round

    staff_site.cookies["tz"] = "Europe/Berlin"
    page = get(staff_site, "/staff/rounds/").content.decode()
    assert 'type="date"' in page and 'name="round_start_0"' in page and 'name="round_start_1"' in page
    assert 'placeholder="HH:MM"' in page and "datetime-local" not in page
    assert "Your time: Europe/Berlin, 24 hours." in page
    data = {key: value for key, value in round_data(name="Berlin").items() if key not in ("round_start", "round_end")}
    data.update({"round_start_0": "2030-01-15", "round_start_1": "10:00", "round_end_0": "2030-01-15", "round_end_1": "18:00"})
    assert post(staff_site, "/staff/rounds/", data, page="/staff/rounds/").status_code == 302
    berlin = Round.objects.get(name="Berlin")
    assert berlin.round_start.astimezone(tz.utc).hour == 9  # 10:00 CET
    page = get(staff_site, f"/staff/rounds/{berlin.uuid}/").content.decode()
    assert "2030-01-15 18:00 CET" in page and 'value="10:00"' in page  # said, and back in the form, in Berlin's time

    staff_site.cookies["tz"] = "Mars/Olympus_Mons"
    page = get(staff_site, f"/staff/rounds/{berlin.uuid}/").content.decode()
    assert "2030-01-15 17:00 UTC" in page and 'value="09:00"' in page


def test_create_a_round(staff_site):
    """A round needs no gameplan to be created: it is shown, and waits for one."""
    from core.models.competition import Round
    from core.models.team import Team

    for name in ("a", "b", "c"):
        Team.objects.create(name=name, competition=competition())
    # No devbox choice: `worms round start` stops them, asked (and starts them again at its end).
    assert 'name="devboxes_off"' not in get(staff_site, "/staff/rounds/").content.decode()
    response = post(staff_site, "/staff/rounds/", round_data(), page="/staff/rounds/")
    assert response.status_code == 302, text(response)[:2000]
    created = Round.objects.get(name="R1")
    assert created.competition == competition() and created.seed >= 0
    assert (created.gameplan, created.team_duration) == ("", 3600)
    page = text(get(staff_site, f"/staff/rounds/{created.uuid}/"))
    assert f"seed {created.seed}" in page and "no gameplan yet" in page

    # With a gameplan the orchestrator lists as valid; never one it does not.
    valid_gameplan()
    valid_gameplan("broken.py", valid=False)
    later = clock_window(days=2)
    assert post(staff_site, "/staff/rounds/", round_data(name="R2", gameplan="round_one.py", **later),
                page="/staff/rounds/").status_code == 302  # fmt: skip
    assert Round.objects.get(name="R2").gameplan == "round_one.py"
    refused = post(staff_site, "/staff/rounds/", round_data(name="R3", gameplan="broken.py", **clock_window(days=3)),
                   page="/staff/rounds/")  # fmt: skip
    assert refused.status_code == 200 and "Select a valid choice" in text(refused)
    assert not Round.objects.filter(name="R3").exists()
    # The form is open again with what failed (it waits behind "Add round" otherwise).
    assert '<details class="add-round__box" open>' in refused.content.decode()

    # Its note, for staff, comes with the form.
    assert post(staff_site, "/staff/rounds/", round_data(name="R4", note="  the dry run  ", **clock_window(days=4)),
                page="/staff/rounds/").status_code == 302  # fmt: skip
    assert Round.objects.get(name="R4").note == "the dry run"

    # Its start may be past, as an edited round's may: its runs take the uploads from before it.
    assert post(staff_site, "/staff/rounds/", round_data(name="R5", round_start="2020-01-01T10:00", round_end="2020-01-01T23:00"),
                page="/staff/rounds/").status_code == 302  # fmt: skip
    assert Round.objects.get(name="R5").round_start.year == 2020


def clock_window(days):
    from core import clock

    start = clock.now() + timedelta(days=days)
    return {"round_start": start.strftime("%Y-%m-%dT%H:%M"), "round_end": (start + timedelta(hours=6)).strftime("%Y-%m-%dT%H:%M")}


@pytest.mark.parametrize("overrides, message", [
    ({"team_duration": 0}, "greater than or equal to 1"),
    ({"team_duration": 7 * 24 * 60 + 1}, "less than or equal to 10080"),
    ({"gameplan": "../etc/passwd"}, "Select a valid choice"),
])  # fmt: skip
def test_round_validation(staff_site, overrides, message):
    from core.models.competition import Round

    response = post(staff_site, "/staff/rounds/", round_data(**overrides), page="/staff/rounds/")
    assert response.status_code == 200 and message in text(response)
    assert not Round.objects.exists()


def test_a_round_must_fit_every_team(staff_site):
    from core.models.competition import Round
    from core.models.team import Team

    for i in range(4):
        Team.objects.create(name=f"t{i}", competition=competition())
    # 4 teams x (15 s fuse + 60 min + 2 min drain + 15 min build/teardown) = 5 h 9 min > 5 h.
    from datetime import datetime

    start = datetime.strptime(round_data()["round_start"], "%Y-%m-%dT%H:%M")
    short = round_data(round_end=(start + timedelta(hours=5)).strftime("%Y-%m-%dT%H:%M"))
    response = post(staff_site, "/staff/rounds/", short, page="/staff/rounds/")
    assert "4 teams need 5 h 9 min" in text(response) and "room for 3" in text(response)
    assert not Round.objects.exists()
    # Shorter runs fit.
    assert post(staff_site, "/staff/rounds/", {**short, "team_duration": 45}, page="/staff/rounds/").status_code == 302


def test_rounds_do_not_overlap_and_there_are_no_dev_rounds(staff_site):
    from core.models.competition import Round

    assert post(staff_site, "/staff/rounds/", round_data(), page="/staff/rounds/").status_code == 302
    clash = post(staff_site, "/staff/rounds/", round_data(name="R2"), page="/staff/rounds/")
    assert "Overlaps R1" in text(clash)
    # The form has no environment any more: a round asked to be "dev" is an ordinary round.
    page = text(get(staff_site, "/staff/rounds/"))
    assert "Dev round" not in page and 'name="environment"' not in page
    assert post(staff_site, "/staff/rounds/", round_data(name="D1", environment="dev", **clock_window(days=3)),
                page="/staff/rounds/").status_code == 302  # fmt: skip
    d1 = Round.objects.get(name="D1")
    assert not d1.competition.is_dev_competition and d1.team_duration == 3600


def test_edit_and_delete_before_the_runs_exist(staff_site):
    """Edited fully before its runs are planned, then all but its seed: also after attempts ran,
    whenever no `worms round start` runs it (its mark). Deleted only before its runs exist."""
    from core.models.competition import Round
    from core.models.rounds import RoundRun
    from core.models.team import Team

    post(staff_site, "/staff/rounds/", round_data(), page="/staff/rounds/")
    r1 = Round.objects.get(name="R1")
    edited = post(staff_site, f"/staff/rounds/{r1.uuid}/", round_data(name="R1b", team_duration=50, seed=42),
                  page=f"/staff/rounds/{r1.uuid}/")  # fmt: skip
    assert edited.status_code == 302, text(edited)[:1500]
    r1.refresh_from_db()
    assert (r1.name, r1.seed, r1.team_duration, r1.gameplan) == ("R1b", 42, 3000, "")

    # Planned, nothing started: the gameplan is added later (the conductor copies it to the
    # runs when it pins it).
    team = Team.objects.create(name="t", competition=competition())
    with as_role("postgres"):  # runs are the conductor's
        run = RoundRun.objects.create(round=r1, team=team, position=0, seed=1, duration=3000)
    valid_gameplan()
    added = post(staff_site, f"/staff/rounds/{r1.uuid}/", round_data(name="R1b", team_duration=50, seed=42,
                 gameplan="round_one.py"), page=f"/staff/rounds/{r1.uuid}/")  # fmt: skip
    assert added.status_code == 302, text(added)[:1500]
    r1.refresh_from_db()
    assert r1.gameplan == "round_one.py"

    # An attempt ran: the round still changes, its start and gameplan too, all but its seed (the
    # next session runs again, asked, the teams whose attempt no longer matches).
    with as_role("postgres"):
        RoundRun.objects.filter(pk=run.pk).update(state=RoundRun.State.FINISHED, gameplan_sha256="ab" * 32)
    page = text(get(staff_site, f"/staff/rounds/{r1.uuid}/"))
    assert "a change reaches the teams that ran" in page and "Seed" not in page
    earlier = round_data(name="R1c", team_duration=40, gameplan="", round_start="2020-01-01T10:00", round_end="2020-01-01T23:00")
    saved = post(staff_site, f"/staff/rounds/{r1.uuid}/", earlier, page=f"/staff/rounds/{r1.uuid}/")
    assert saved.status_code == 302, text(saved)[:1500]
    r1.refresh_from_db()
    assert (r1.name, r1.seed, r1.team_duration, r1.gameplan, r1.round_start.year) == ("R1c", 42, 2400, "", 2020)

    # While `worms round start` runs it (its mark), nothing changes; a killed session's mark goes stale.
    from core import clock

    with as_role("postgres"):
        Round.objects.filter(pk=r1.pk).update(session_seen_at=clock.now())
    assert "runs it now" in text(get(staff_site, f"/staff/rounds/{r1.uuid}/"))
    post(staff_site, f"/staff/rounds/{r1.uuid}/", round_data(name="nope"), page=f"/staff/rounds/{r1.uuid}/")
    r1.refresh_from_db()
    assert r1.name == "R1c"
    with as_role("postgres"):
        Round.objects.filter(pk=r1.pk).update(session_seen_at=clock.now() - timedelta(seconds=Round.SESSION_STALE + 1))
    post(staff_site, f"/staff/rounds/{r1.uuid}/", round_data(name="R1d", gameplan="round_one.py"), page=f"/staff/rounds/{r1.uuid}/")
    r1.refresh_from_db()
    assert (r1.name, r1.gameplan) == ("R1d", "round_one.py")
    post(staff_site, f"/staff/rounds/{r1.uuid}/delete/")
    assert Round.objects.filter(pk=r1.pk).exists()

    post(staff_site, "/staff/rounds/", round_data(name="R9", round_start=round_data()["round_end"],
                                                    round_end="2099-01-01T00:00"), page="/staff/rounds/")  # fmt: skip
    r9 = Round.objects.get(name="R9")
    assert post(staff_site, f"/staff/rounds/{r9.uuid}/delete/").status_code == 302
    assert not Round.objects.filter(pk=r9.pk).exists()


def test_a_rounds_note_is_staffs_own(staff_site):
    """A note: in the round's form (created with it, edited with it), or alone while a session
    runs the round (only the note); shown as text, escaped, on the staff pages; empty removes it;
    no one else can write it, and no team template shows it."""
    from core.models.competition import Round
    from core.models.user import User

    post(staff_site, "/staff/rounds/", round_data(), page="/staff/rounds/")
    r1 = Round.objects.get(name="R1")
    edited = post(staff_site, f"/staff/rounds/{r1.uuid}/", round_data(note="from the form"), page=f"/staff/rounds/{r1.uuid}/")
    assert edited.status_code == 302, text(edited)[:1500]
    r1.refresh_from_db()
    assert r1.note == "from the form"
    saved = post(staff_site, f"/staff/rounds/{r1.uuid}/note/", {"note": "  check the seed <b>first</b>  "}, page=f"/staff/rounds/{r1.uuid}/")
    assert saved.status_code == 302 and saved["Location"] == f"/staff/rounds/{r1.uuid}/"
    r1.refresh_from_db()
    assert r1.note == "check the seed <b>first</b>" and r1.name == "R1"
    for path in ("/staff/rounds/", f"/staff/rounds/{r1.uuid}/"):
        page = get(staff_site, path).content.decode()
        assert '<p class="round-note' in page and "check the seed &lt;b&gt;first&lt;/b&gt;" in page and "<b>first</b>" not in page
    post(staff_site, f"/staff/rounds/{r1.uuid}/note/", {"note": "x" * 600}, page="/staff/rounds/")
    r1.refresh_from_db()
    assert r1.note == "x" * 500
    post(staff_site, f"/staff/rounds/{r1.uuid}/note/", {"note": " "}, page="/staff/rounds/")
    r1.refresh_from_db()
    assert r1.note == ""

    student = User.objects.create(username="student")
    staff_site.force_login(student)
    assert post(staff_site, f"/staff/rounds/{r1.uuid}/note/", {"note": "mine"}).status_code == 302
    r1.refresh_from_db()
    assert r1.note == ""
    templates = REPO / "projects" / "dashboard" / "dashboard" / "templates"
    shown = [p.relative_to(templates).as_posix() for p in templates.rglob("*.html") if re.search(r"round\w*\.note\b", p.read_text())]
    assert sorted(shown) == ["staff/round.html", "staff/rounds.html"], shown


def test_a_round_is_deleted_with_its_attempts_unless_a_session_runs_it(staff_site):
    """Deleted from its staff page with its attempts and their records, as the dashboard's own
    role, once staff confirm that; not while `worms round start` runs it."""
    from core import clock
    from core.models.competition import Round
    from core.models.rounds import HostJob, RoundRun, RunEvent
    from core.models.team import Team
    from core.models.user import User
    from core.models.vm import VirtualMachine

    post(staff_site, "/staff/rounds/", round_data(name="R1"), page="/staff/rounds/")
    r1 = Round.objects.get(name="R1")
    with as_role("postgres"):
        team = Team.objects.create(name="t", competition=competition())
        run = RoundRun.objects.create(round=r1, team=team, position=0, seed=1, duration=3000, state=RoundRun.State.FINISHED)
        vm = VirtualMachine.objects.create(vm_identifier="sandbox-a", vm_maintenance_ip="10.4.0.10", round=r1, run=run)
        RunEvent.objects.create(run=run, kind=RunEvent.Kind.STATE, data={"state": "finished"})
        RunEvent.objects.create(run=run, kind=RunEvent.Kind.VM_STOPPED, vm=vm)
        job = HostJob.objects.create(kind=HostJob.Kind.PREPARE, run=run)
        Round.objects.filter(pk=r1.pk).update(session_seen_at=clock.now())
    page = f"/staff/rounds/{r1.uuid}/"
    assert "can be deleted once that session has ended" in text(get(staff_site, page))
    post(staff_site, f"{page}delete/", {"with_attempts": "yes"}, page=page)
    assert Round.objects.filter(pk=r1.pk).exists()  # a session runs it
    with as_role("postgres"):
        Round.objects.filter(pk=r1.pk).update(session_seen_at=None)
    assert "with its 1 attempt and everything under them" in text(get(staff_site, page))
    post(staff_site, f"{page}delete/", page=page)
    assert RoundRun.objects.filter(pk=run.pk).exists()  # its attempts not confirmed
    deleted = post(staff_site, f"{page}delete/", {"with_attempts": "yes"}, page=page)
    assert deleted.status_code == 302 and deleted["Location"] == "/staff/rounds/"
    assert not Round.objects.filter(pk=r1.pk).exists() and not RoundRun.objects.filter(pk=run.pk).exists()
    assert not VirtualMachine.objects.filter(pk=vm.pk).exists() and not HostJob.objects.filter(pk=job.pk).exists()
    assert not RunEvent.objects.filter(run_id=run.pk).exists()
    # (Its round_deleted event: the events role's, which these tests do not have.) The dashboard
    # deletes a round and what is under it; the orchestrator, which runs no session, does not.
    from django.db import connection

    with as_role("postgres"):
        r2 = Round.objects.create(name="R2", seed=1, competition=competition())
    staff_site.force_login(User.objects.create(username="student-del"))
    post(staff_site, f"/staff/rounds/{r2.uuid}/delete/")
    assert Round.objects.filter(pk=r2.pk).exists()
    with as_role("django_dashboard"), connection.cursor() as cursor:
        cursor.execute("SELECT has_table_privilege('django_dashboard', 'public.rounds', 'DELETE'), "
                       "has_table_privilege('django_dashboard', 'public.round_runs', 'DELETE'), "
                       "has_table_privilege('django_orchestrator', 'public.rounds', 'DELETE')")  # fmt: skip
        assert cursor.fetchone() == (True, True, False)


def test_the_round_pages_show_the_attempt_under_way_in_the_viewers_time(staff_site):
    """An attempt under way: its steps, its own time axis and what it did (round_progress._attempt),
    on the round's page and the rounds page, in the viewer's time zone (2026-11-30: a local name in
    _attempt hid the `at` helper, and both pages failed while an attempt ran)."""
    from core import clock
    from core.models.competition import Round
    from core.models.rounds import RoundRun, RunEvent
    from core.models.team import Team

    post(staff_site, "/staff/rounds/", round_data(name="R1"), page="/staff/rounds/")
    r1 = Round.objects.get(name="R1")
    now = clock.now()
    with as_role("postgres"):
        team = Team.objects.create(name="Blue", competition=competition())
        run = RoundRun.objects.create(round=r1, team=team, position=0, seed=1, duration=3000, state=RoundRun.State.RUNNING,
                                      worm_start_at=now - timedelta(minutes=5), ends_at=now + timedelta(minutes=45))  # fmt: skip
        RunEvent.objects.create(run=run, kind=RunEvent.Kind.STATE, data={"state": "preparing"}, ts=now - timedelta(minutes=8))
        RunEvent.objects.create(run=run, kind=RunEvent.Kind.STATE, data={"state": "running"}, ts=now - timedelta(minutes=6))
    for zone in ("Europe/Berlin", ""):
        staff_site.cookies["tz"] = zone
        for path in (f"/staff/rounds/{r1.uuid}/", "/staff/rounds/"):
            page = get(staff_site, path)
            assert page.status_code == 200, (zone, path)
            assert "Now: #1 Blue, attempt 1" in page.content.decode(), (zone, path)


def test_the_round_page_has_its_attempts_and_host_steps_on_its_timeline(staff_site):
    """The round page: the rounds before and after it; its timeline, each attempt's block linking
    its details (replay, upload) and the host's steps under them (a failed one with why); no runs
    table, no logs, no host jobs table, nothing of what teams read. The rounds page: a timeline
    only while a round is being run, and the new round's form behind "Add round"."""
    from core import clock
    from core.models.competition import Round
    from core.models.rounds import HostJob, RoundRun, RunEvent
    from core.models.team import Team

    for name, days in (("R1", 1), ("R2", 2), ("R3", 3)):
        post(staff_site, "/staff/rounds/", round_data(name=name, **clock_window(days=days)), page="/staff/rounds/")
    r1, r2, r3 = (Round.objects.get(name=name) for name in ("R1", "R2", "R3"))
    now = clock.now()
    with as_role("postgres"):
        team = Team.objects.create(name="Blue", competition=competition())
        run = RoundRun.objects.create(round=r2, team=team, position=0, seed=1, duration=3000, state=RoundRun.State.FINISHED,
                                      worm_start_at=now - timedelta(minutes=10), finished_at=now - timedelta(minutes=2))  # fmt: skip
        RunEvent.objects.create(run=run, kind=RunEvent.Kind.STATE, data={"state": "preparing"}, ts=now - timedelta(minutes=12))
        build = HostJob.objects.create(kind=HostJob.Kind.BUILD, params={"round": r2.pk}, state=HostJob.State.FAILED, error="tofu died",
                                       started_at=now - timedelta(minutes=30), finished_at=now - timedelta(minutes=20))  # fmt: skip
        prepare = HostJob.objects.create(kind=HostJob.Kind.PREPARE, run=run, state=HostJob.State.DONE,
                                         started_at=now - timedelta(minutes=12), finished_at=now - timedelta(minutes=11))  # fmt: skip
    page = get(staff_site, f"/staff/rounds/{r2.uuid}/").content.decode()
    assert f'href="/staff/rounds/{r1.uuid}/" rel="prev"' in page and f'href="/staff/rounds/{r3.uuid}/" rel="next"' in page
    assert f'href="#run-{run.uuid}"' in page and f'id="run-{run.uuid}"' in page and f"#run={run.uuid}" in page
    assert f'href="#job-{build.id}"' in page and f'id="job-{build.id}"' in page and "tofu died" in page
    assert f'href="#job-{prepare.id}"' in page and f'id="job-{prepare.id}"' in page
    for gone in ("What teams read", 'id="runs-title"', 'id="logs-title"', 'id="jobs-title"', 'id="params-title"'):
        assert gone not in page, gone
    first = get(staff_site, f"/staff/rounds/{r1.uuid}/").content.decode()
    assert "no earlier round" in first and f'href="/staff/rounds/{r2.uuid}/" rel="next"' in first

    rounds = get(staff_site, "/staff/rounds/").content.decode()
    assert 'id="round-progress"' not in rounds and "Right now" not in rounds  # no round is being run
    assert '<details class="add-round__box">' in rounds and "Add round" in rounds
    with as_role("postgres"):
        Round.objects.filter(pk=r2.pk).update(session_seen_at=clock.now())
    rounds = get(staff_site, "/staff/rounds/").content.decode()
    assert 'id="round-progress"' in rounds and f'id="run-{run.uuid}"' in rounds


def test_round_parameters_reach_the_runs_and_the_conductor(db_clean):
    from core.models.competition import Competition, Round
    from core.models.team import Team
    from orchestrator.rounds.planner import plan_round

    comp = Competition.objects.create(name="c")
    Team.objects.create(name="t", competition=comp)
    from django.utils import timezone

    round_obj = Round.objects.create(competition=comp, name="R", seed=3, gameplan="round_one.py", team_duration=900,
                                     round_start=timezone.now(), round_end=timezone.now() + timedelta(hours=1))  # fmt: skip
    [run] = plan_round(round_obj)
    assert (run.gameplan, run.duration, run.gameplan_sha256, run.attempt) == ("round_one.py", 900, "", 0)


def test_the_form_bounds_are_the_gameplans(db_clean):
    """The dashboard and the gameplan framework bound a team's duration the same way."""
    import sys

    from core import schedule

    sys.path.insert(0, str(REPO / "src"))
    from gameplan.definition import LIMITS

    default, low, high = schedule.TEAM_DURATION
    assert (low, high) == LIMITS["round_duration"] and low <= default <= high
