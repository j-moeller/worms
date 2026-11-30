"""Template context of every dashboard page."""

from django.utils import timezone


def time_zone(request):
    """`time_zone`: the abbreviation of the zone the page's dates are in now (CET, CEST, UTC, ...),
    for a heading or a note; a date itself says its own (|date:"... T"). TimeZoneMiddleware."""
    return {"time_zone": timezone.localtime().strftime("%Z") or timezone.get_current_timezone_name()}
