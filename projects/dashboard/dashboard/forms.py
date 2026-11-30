"""Forms of the staff pages (dashboard/views/staff*.py).

Plain Django forms rendered by the shared field template
(templates/staff/_field.html); they work without JavaScript. Every value is
validated here. A round's gameplan is picked by file name from the list the
orchestrator keeps (GameplanFile): the dashboard never reads a gameplan.
"""

from __future__ import annotations

import random

from core import accounts, schedule
from core.models.competition import Round
from core.models.notification import Notification
from core.models.team import Team
from django import forms
from django.core.exceptions import ValidationError
from django.utils import timezone


class DateTime24(forms.MultiWidget):
    """A date and a time of day on 24 hours: the browser's date picker, and the time typed as HH:MM.
    (A browser's own date-time input shows AM/PM in some locales, whatever the page asks.) In the
    viewer's time zone (dashboard.middleware.TimeZoneMiddleware), which the field converts. One
    value posted alone, "YYYY-MM-DDTHH:MM" as a script sends it, is taken as it is."""

    TIME = "([01][0-9]|2[0-3]):[0-5][0-9]"

    def __init__(self, attrs=None):
        widgets = [
            forms.DateInput(attrs={"type": "date"}, format="%Y-%m-%d"),
            forms.TextInput(attrs={"pattern": self.TIME, "placeholder": "HH:MM", "inputmode": "numeric",
                                   "maxlength": "5", "size": "5", "title": "24-hour time, HH:MM"}),  # fmt: skip
        ]
        super().__init__(widgets, attrs)

    def decompress(self, value):
        if not value:
            return [None, None]
        if isinstance(value, str):  # posted back as it was entered
            day, _, time = value.replace("T", " ").partition(" ")
            return [day, time[:5]]
        local = timezone.localtime(value) if timezone.is_aware(value) else value
        return [local.date(), local.strftime("%H:%M")]

    def value_from_datadict(self, data, files, name):
        if name in data:
            return data.get(name)
        day, time = super().value_from_datadict(data, files, name)
        return f"{day or ''} {time or ''}".strip()

    def value_omitted_from_data(self, data, files, name):
        return name not in data and super().value_omitted_from_data(data, files, name)


def _datetime(label, required=True, help_text=""):
    return forms.DateTimeField(label=label, required=required, widget=DateTime24(), help_text=help_text)


class StyledForm(forms.Form):
    """Gives every widget the site's input class (base.css); a date-time field says the zone its
    time is in (the viewer's)."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        zone = timezone.get_current_timezone_name()
        for field in self.fields.values():
            if not isinstance(field.widget, forms.CheckboxInput):
                field.widget.attrs.setdefault("class", "input")
            if isinstance(field.widget, DateTime24):
                field.help_text = f"{field.help_text} Your time: {zone}, 24 hours.".strip()


# -- competition ---------------------------------------------------------------


class CompetitionForm(StyledForm):
    name = forms.CharField(max_length=200)
    registration_starts_at = _datetime("Registration opens", required=False)
    registration_ends_at = _datetime("Registration closes", required=False)

    def clean(self):
        data = super().clean()
        start, end = data.get("registration_starts_at"), data.get("registration_ends_at")
        if (start is None) != (end is None):
            raise ValidationError("Set both registration dates, or neither (no registration window).")
        if start is not None and end <= start:
            raise ValidationError("Registration must close after it opens.")
        return data


# -- users -----------------------------------------------------------------------


class TeamChoice(forms.ModelChoiceField):
    def label_from_instance(self, team):
        return team.name


class UserCreateForm(StyledForm):
    email = forms.EmailField(label="Email (the username)", max_length=accounts.MAX_USERNAME_LENGTH)
    first_name = forms.CharField(max_length=150, required=False)
    last_name = forms.CharField(label="Surname", max_length=150, required=False)
    team = TeamChoice(queryset=Team.objects.none(), required=False, empty_label="— no team —")

    def __init__(self, *args, competition=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["team"].queryset = Team.objects.filter(competition=competition).order_by("name")


class UserImportForm(StyledForm):
    csv_file = forms.FileField(label="CSV file", required=False)
    csv_text = forms.CharField(
        label="…or paste the CSV", required=False, widget=forms.Textarea(attrs={"rows": 6}),
        help_text="A header row, then one person per row: email, first name, surname and optionally team.",
    )  # fmt: skip

    MAX_BYTES = 512 * 1024

    def clean(self):
        data = super().clean()
        upload, text = data.get("csv_file"), (data.get("csv_text") or "").strip()
        if upload is None and not text:
            raise ValidationError("Choose a CSV file or paste the CSV.")
        if upload is not None:
            if upload.size > self.MAX_BYTES:
                raise ValidationError("The CSV is too large (at most 512 KiB).")
            try:
                text = upload.read().decode("utf-8-sig")
            except UnicodeDecodeError:
                raise ValidationError("The CSV must be UTF-8 text.")
        if len(text.encode("utf-8")) > self.MAX_BYTES:
            raise ValidationError("The CSV is too large (at most 512 KiB).")
        data["text"] = text
        return data


class UserEditForm(StyledForm):
    first_name = forms.CharField(max_length=150, required=False)
    last_name = forms.CharField(label="Surname", max_length=150, required=False)
    email = forms.EmailField(max_length=254, required=False)


class UserTeamForm(StyledForm):
    team = TeamChoice(queryset=Team.objects.none(), required=False, empty_label="— no team —")

    def __init__(self, *args, competition=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["team"].queryset = Team.objects.filter(competition=competition).order_by("name")


# -- teams -----------------------------------------------------------------------


class TeamForm(StyledForm):
    name = forms.CharField(max_length=100)
    max_members = forms.IntegerField(label="Members at most", min_value=1, max_value=20, initial=2)

    def __init__(self, *args, competition=None, team=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.competition, self.team = competition, team

    def clean_name(self):
        name = self.cleaned_data["name"].strip()
        if not name:
            raise ValidationError("A team needs a name.")
        clash = Team.objects.filter(competition=self.competition, name__iexact=name)
        if self.team is not None:
            clash = clash.exclude(pk=self.team.pk)
        if clash.exists():
            raise ValidationError(f"A team named {name!r} already exists.")
        return name

    def clean_max_members(self):
        value = self.cleaned_data["max_members"]
        if self.team is not None and value < self.team.users.count():
            raise ValidationError(f"{self.team.name} already has {self.team.users.count()} members.")
        return value


class AddMemberForm(StyledForm):
    user = forms.ModelChoiceField(queryset=None, label="Add a member", empty_label="— choose a user —")

    def __init__(self, *args, competition=None, **kwargs):
        from core.models.user import User

        super().__init__(*args, **kwargs)
        # Active accounts that are not in a team of this competition yet.
        self.fields["user"].queryset = (
            User.objects.filter(is_active=True, is_superuser=False)
            .exclude(team_memberships__team__competition=competition)
            .order_by("username")
        )
        self.fields["user"].label_from_instance = lambda user: user.username


# -- rounds ----------------------------------------------------------------------

def _minutes(label, default, low, high, required=True, help_text=""):
    return forms.IntegerField(
        label=label, initial=default, min_value=low, max_value=high, required=required, help_text=help_text
    )


class RoundForm(StyledForm):
    """A round of the competition: every team's worm runs by the round's gameplan, one team
    after another (docs/05-live-environment.md)."""

    name = forms.CharField(max_length=100)
    round_start = _datetime("Starts", help_text="The upload deadline.")
    round_end = _datetime("Ends")
    # Only gameplans the orchestrator and the host both hold, and find valid (docs/05-live-environment.md).
    gameplan = forms.ChoiceField(required=False, help_text="A valid file in gameplans/; it can be chosen later.")
    team_duration = _minutes(
        "Duration per team (min)", schedule.TEAM_DURATION[0] // 60, schedule.TEAM_DURATION[1] // 60,
        schedule.TEAM_DURATION[2] // 60, help_text="From the worm's start: the gameplan's round_duration.",
    )  # fmt: skip
    seed = forms.IntegerField(required=False, min_value=0, max_value=2**62, help_text="Empty: random. It sets the teams' order.")
    note = forms.CharField(required=False, max_length=500, strip=True, widget=forms.Textarea(attrs={"rows": 2}),
                           help_text="For staff: never shown to a team.")  # fmt: skip
    # A round whose runs are planned: all but its seed (the order the teams run in, fixed then).
    PLANNED_FIELDS = ("name", "round_start", "round_end", "gameplan", "team_duration", "note")

    def __init__(self, *args, competition=None, instance=None, planned=False, **kwargs):
        from core.models.rounds import GameplanFile

        super().__init__(*args, **kwargs)
        self.competition, self.instance, self.planned = competition, instance, planned
        if planned:
            for name in list(self.fields):
                if name not in self.PLANNED_FIELDS:
                    del self.fields[name]
        # The label names the version (the first 12 hex digits of its SHA-256, as Staff → Gameplans
        # and `worms show gameplans` do): `sha256sum gameplans/<file>` tells whether it is the one.
        choices = [(g.filename, f"{g.filename} · {g.version_id[:12]}" if g.version_id else g.filename)
                   for g in GameplanFile.objects.filter(valid=True).order_by("filename")]  # fmt: skip
        current = instance.gameplan if instance is not None else ""
        if current and current not in dict(choices):
            choices.append((current, f"{current} (not valid now)"))
        self.fields["gameplan"].choices = [("", "— none yet —"), *choices]

    def clean_gameplan(self):
        from core.models.rounds import GameplanFile

        value = self.cleaned_data["gameplan"]
        if value and not GameplanFile.objects.filter(filename=value, valid=True).exists():
            raise ValidationError("Choose a gameplan the orchestrator lists as valid.")
        return value

    def clean(self):
        data = super().clean()
        if self.errors:
            return data
        start = data.get("round_start", self.instance.round_start if self.instance else None)
        end = data.get("round_end")
        if start is not None and end is not None and end <= start:
            self.add_error("round_end", "The round must end after it starts.")
        # Its start may be anywhere, a new round's too (until 2026-11-30 a new one's had to be in the
        # future, from when rounds started themselves): its runs take the uploads from before it,
        # and only `worms round start` runs it.
        return data

    # -- results ---------------------------------------------------------------

    def team_duration_seconds(self) -> int:
        return self.cleaned_data["team_duration"] * 60

    def chosen_seed(self) -> int:
        value = self.cleaned_data.get("seed")
        return value if value is not None else random.SystemRandom().randrange(2**62)

    @staticmethod
    def initial_from(round_obj) -> dict:
        """Form values of an existing round (seconds back to minutes)."""
        return {
            "name": round_obj.name,
            "round_start": round_obj.round_start,
            "round_end": round_obj.round_end,
            "seed": round_obj.seed,
            "gameplan": round_obj.gameplan,
            "team_duration": round_obj.team_duration // 60,
            "note": round_obj.note,
        }


def overlapping_round(competition, start, end, exclude=None):
    """Another round of the competition whose window overlaps [start, end)."""
    rounds = Round.objects.filter(competition=competition, round_start__lt=end, round_end__gt=start)
    if exclude is not None:
        rounds = rounds.exclude(pk=exclude.pk)
    return rounds.order_by("round_start").first()


# -- notifications -------------------------------------------------------------


class NotificationForm(StyledForm):
    """A notification to the teams (core/models/notification.py): for every team, or for the
    teams of the current competition that it names."""

    severity = forms.ChoiceField(choices=Notification.Severity.choices, initial=Notification.Severity.INFO)
    message = forms.CharField(max_length=2000, widget=forms.Textarea(attrs={"rows": 5}),
                              help_text="Plain text; line breaks and links are kept.")  # fmt: skip
    audience = forms.ChoiceField(label="For", choices=Notification.Audience.choices, initial=Notification.Audience.ALL,
                                 widget=forms.RadioSelect)  # fmt: skip
    teams = forms.ModelMultipleChoiceField(queryset=Team.objects.none(), required=False, widget=forms.CheckboxSelectMultiple)
    active = forms.BooleanField(required=False, initial=True, help_text="Shown to the teams now. Off: kept, but hidden.")

    def __init__(self, *args, competition=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["teams"].queryset = Team.objects.filter(competition=competition).order_by("name")
        for name in ("audience", "teams"):  # lists of choices, not text inputs
            self.fields[name].widget.attrs.pop("class", None)

    def clean_message(self):
        message = self.cleaned_data["message"].strip()
        if not message:
            raise ValidationError("Write the message.")
        return message

    def clean(self):
        data = super().clean()
        if data.get("audience") == Notification.Audience.TEAMS and not data.get("teams"):
            self.add_error("teams", "Choose at least one team, or send it to every team.")
        if data.get("audience") == Notification.Audience.ALL:
            data["teams"] = []
        return data
