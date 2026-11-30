import os
import sys
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent.parent


def env(name, default=None, *, required=False):
    """Read a configuration value from the environment.

    Secrets (SECRET_KEY, DB passwords, Proxmox token, ...) are injected into the
    service environment by systemd from a root-owned 0600 EnvironmentFile that
    Ansible renders from the encrypted vault. Nothing sensitive is hardcoded.
    """
    value = os.environ.get(name, default)
    if required and (value is None or value == ""):
        raise ImproperlyConfigured(f"Missing required environment variable: {name}")
    return value


def postgres_database(user, password):
    """Build a TLS-verified PostgreSQL connection dict for the given role."""
    options = {"sslmode": env("DB_SSLMODE", "verify-full")}
    sslrootcert = env("DB_SSLROOTCERT")
    if sslrootcert:
        options["sslrootcert"] = sslrootcert

    return {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": env("DB_NAME", required=True),
        "USER": user,
        "PASSWORD": password,
        "HOST": env("DB_HOST", required=True),
        "PORT": env("DB_PORT", "5432"),
        "OPTIONS": options,
    }


MAX_UPLOAD_SIZE = 100 * 1024 * 1024  # 100 MiB
# Per team, so one team cannot fill the dashboard VM's disk (docs/07-security.md, D11):
# what its uploads keep stored (an artifact counts once, however often it is uploaded),
# and how many uploads it may make in an hour.
UPLOAD_TEAM_QUOTA = 10 * 1024 * 1024 * 1024  # 2 GiB
UPLOAD_TEAM_PER_HOUR = 30
CHUNK_SIZE = 1024 * 1024  # 1 MiB

# The timing of one team's run in a round, in seconds (core/schedule.py): the fuse between a
# gameplan's deploy_worm() and the worm's start, the drain after the run, and the allowance for
# building, checking and tearing down a sandbox (to tell whether every team fits in a round).
# A round's duration per team is its own (Round.team_duration).
ROUND_TIMING = {
    "worm_start_delay": int(env("ROUND_WORM_START_DELAY", "15")),
    "end_drain": int(env("ROUND_END_DRAIN", "120")),
    "slot_overhead": int(env("ROUND_SLOT_OVERHEAD", "900")),
}

# Quick-start development settings - unsuitable for production
# See https://docs.djangoproject.com/en/6.1/howto/deployment/checklist/

# SECURITY WARNING: keep the secret key used in production secret!

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = os.environ.get("PRODUCTION", None) != "1"

# To stderr: stdout is reserved for machine-readable command output (e.g.
# `manage.py create_users` prints an email,password CSV there).
# PRODUCTION=1 means the deployed settings (DEBUG off), on the production and the
# development system alike; which system this is, `worms` says (WORMS_ENVIRONMENT,
# from the switch in ansible/group_vars/all.yml).
if DEBUG:
    print("[DEBUG] We are running in DEBUG mode", file=sys.stderr)
elif os.environ.get("WORMS_ENVIRONMENT"):
    print(f"[{os.environ['WORMS_ENVIRONMENT']}] deployed settings, DEBUG off", file=sys.stderr)
else:
    print("[PRODUCTION] We are running in PRODUCTION mode", file=sys.stderr)

# SECRET_KEY and ALLOWED_HOSTS: a throwaway value for local development, and
# strictly environment-provided values in production (no hardcoded secrets).
if DEBUG:
    SECRET_KEY = "django-insecure-@@iayl=pwga9ptu0rjh476a#jhfs#274vkky#avp80b5auytf$"
    ALLOWED_HOSTS = ["worms-pve.mlsec.tu-berlin.de", "localhost", "127.0.0.1"]
else:
    SECRET_KEY = env("DJANGO_SECRET_KEY", required=True)
    ALLOWED_HOSTS = [
        host.strip()
        for host in env("DJANGO_ALLOWED_HOSTS", "").split(",")
        if host.strip()
    ]
    if not ALLOWED_HOSTS:
        raise ImproperlyConfigured("DJANGO_ALLOWED_HOSTS must be set in production")

    # nginx terminates TLS and forwards X-Forwarded-Proto.
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = "DENY"
    # Same-origin form posts need no entry here: nginx forwards the Host
    # header with its port, so Django's origin check (Origin == https://Host)
    # passes for whatever name/port the browser used. These are for origins
    # that differ from the Host Django sees (another proxy in front that
    # rewrites Host): DJANGO_CSRF_TRUSTED_ORIGINS, full origins with scheme
    # and port, comma-separated (e.g. https://worms.example.org:8443).
    CSRF_TRUSTED_ORIGINS = [
        f"https://{host}" for host in ALLOWED_HOSTS if not host[0].isdigit()
    ] + [
        origin.strip()
        for origin in env("DJANGO_CSRF_TRUSTED_ORIGINS", "").split(",")
        if origin.strip()
    ]

INSTALLED_APPS = [
    "core",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]


# Database
# https://docs.djangoproject.com/en/6.1/ref/settings/#databases

if DEBUG:
    # Local development uses a throwaway SQLite file in the project directory;
    # production (PRODUCTION=1) uses PostgreSQL, configured per app below.
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }


# The organisers' own team (staff who play along): out of the leaderboards and the teams' places
# for everyone not in it, as if it had not played; its members see it ranked with the others
# (dashboard/views/util.py, hidden_team_ids). By its name, in the competition shown.
ADMIN_TEAM_NAME = env("DASHBOARD_ADMIN_TEAM_NAME", "Mighty Admins")

# Password validation
# https://docs.djangoproject.com/en/6.1/ref/settings/#auth-password-validators

LOGIN_URL = "/login/"

AUTH_USER_MODEL = "core.User"
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]


# Internationalization
# https://docs.djangoproject.com/en/6.1/topics/i18n/

LANGUAGE_CODE = "en-us"

TIME_ZONE = "UTC"

USE_I18N = True

USE_TZ = True


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/6.1/howto/static-files/

STATIC_URL = "static/"
# `manage.py collectstatic` writes here at deploy (role django_app); nginx
# serves it at /static/.
STATIC_ROOT = env("DJANGO_STATIC_ROOT", str(BASE_DIR / "staticfiles"))


# Uploaded worms (dashboard/views/uploads.py). In production the dashboard's
# DJANGO_MEDIA_ROOT (role django_app; the round agent reads the files from the
# same directory over SSH). Locally a directory in the project.
MEDIA_ROOT = env("DJANGO_MEDIA_ROOT", str(BASE_DIR / "media"))


# Email
# https://docs.djangoproject.com/en/6.1/topics/email/#topic-email-configuration

# MAILERS = {
#     'default': {
#         'BACKEND': 'django.core.mail.backends.console.EmailBackend',
#     },
# }

LOG_LEVEL = os.getenv("DJANGO_LOG_LEVEL", "INFO").upper()

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {
        "require_debug_false": {
            "()": "django.utils.log.RequireDebugFalse",
        },
    },
    "formatters": {
        "verbose": {
            "format": (
                "{asctime} {levelname} " "[{name}] {process:d} {thread:d} " "{message}"
            ),
            "style": "{",
        },
        "simple": {
            "format": "{levelname} {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
        },
        "mail_admins": {
            "class": "django.utils.log.AdminEmailHandler",
            "level": "ERROR",
            "filters": ["require_debug_false"],
        },
    },
    "loggers": {
        # Your application logs.
        "django": {
            "handlers": ["console", "mail_admins"],
            "level": LOG_LEVEL,
            "propagate": False,
        },
        "django.request": {
            "handlers": ["console", "mail_admins"],
            "level": "ERROR",
            "propagate": False,
        },
        "django.server": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
        # Database queries. Keep this WARNING in production.
        "django.db.backends": {
            "handlers": ["console"],
            "level": "WARNING",
            "propagate": False,
        },
        # Security-related events.
        "django.security": {
            "handlers": ["console", "mail_admins"],
            "level": "WARNING",
            "propagate": False,
        },
    },
}
