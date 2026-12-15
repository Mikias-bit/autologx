"""Autologx-only GCP provisioning. Requires an authenticated gcloud operator.

No credentials are printed or written to repository files. Database remains in Neon.
Run a specific phase; all gcloud commands explicitly target project autologx.
"""
import base64
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
import urllib.request

PROJECT = 'autologx'
NUMBER = '640189662814'
REGION = 'europe-west4'
TASK_REGION = 'europe-west1'
ROOT = Path(__file__).resolve().parents[1]
GCLOUD = shutil.which('gcloud.cmd') or shutil.which('gcloud')
REPO = 'autologx-images'
BUCKET = f'autologx-build-source-{NUMBER}'
IMAGE = f'{REGION}-docker.pkg.dev/{PROJECT}/{REPO}/backend:bootstrap-20261113'
RUNTIME = f'autologx-runtime@{PROJECT}.iam.gserviceaccount.com'
BUILD = f'autologx-build@{PROJECT}.iam.gserviceaccount.com'
IDENTITIES = ['autologx-runtime', 'autologx-build', 'autologx-gmail-push',
              'autologx-gmail-worker', 'autologx-ms-worker', 'autologx-imap-worker']


def gc(*args, data=None):
    result = subprocess.run([GCLOUD, *args, f'--project={PROJECT}', '--quiet', '--format=json'],
                            input=data, capture_output=True, text=True, encoding='utf-8')
    if result.returncode:
        raise RuntimeError(result.stderr.strip())
    return json.loads(result.stdout) if result.stdout.strip() else None


def rest(url, payload):
    # Access token stays in process memory; never emitted to stdout or command arguments.
    token = subprocess.run([GCLOUD, 'auth', 'print-access-token', f'--project={PROJECT}'],
                           capture_output=True, text=True, check=True).stdout.strip()
    request = urllib.request.Request(url, data=json.dumps(payload).encode(), method='POST',
                                     headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def add_secret(name, value):
    rest(f'https://secretmanager.googleapis.com/v1/projects/{PROJECT}/secrets/{name}:addVersion',
         {'payload': {'data': base64.b64encode(value.encode()).decode()}})


def foundation():
    existing = {row['email'] for row in gc('iam', 'service-accounts', 'list') or []}
    for name in IDENTITIES:
        if f'{name}@{PROJECT}.iam.gserviceaccount.com' not in existing:
            gc('iam', 'service-accounts', 'create', name, f'--display-name={name}')
        print(f'Identity ready: {name}', flush=True)
    repos = gc('artifacts', 'repositories', 'list', f'--location={REGION}') or []
    if not any(row['name'].endswith('/' + REPO) for row in repos):
        gc('artifacts', 'repositories', 'create', REPO, '--repository-format=docker', f'--location={REGION}')
    gc('artifacts', 'repositories', 'add-iam-policy-binding', REPO, f'--location={REGION}',
       f'--member=serviceAccount:{BUILD}', '--role=roles/artifactregistry.writer')
    buckets = gc('storage', 'buckets', 'list') or []
    if not any(row.get('name') == BUCKET for row in buckets):
        gc('storage', 'buckets', 'create', f'gs://{BUCKET}', f'--location={REGION}', '--uniform-bucket-level-access')
    gc('storage', 'buckets', 'add-iam-policy-binding', f'gs://{BUCKET}',
       f'--member=serviceAccount:{BUILD}', '--role=roles/storage.objectViewer')
    gc('projects', 'add-iam-policy-binding', PROJECT, f'--member=serviceAccount:{BUILD}',
       '--role=roles/logging.logWriter', '--condition=None')
    topics = gc('pubsub', 'topics', 'list') or []
    if not any(row['name'].endswith('/autologx-gmail-events') for row in topics):
        gc('pubsub', 'topics', 'create', 'autologx-gmail-events', f'--message-storage-policy-allowed-regions={REGION}')
    gc('pubsub', 'topics', 'add-iam-policy-binding', 'autologx-gmail-events',
       '--member=serviceAccount:gmail-api-push@system.gserviceaccount.com', '--role=roles/pubsub.publisher')
    rest(f'https://serviceusage.googleapis.com/v1beta1/projects/{NUMBER}/services/pubsub.googleapis.com:generateServiceIdentity', {})
    gc('iam', 'service-accounts', 'add-iam-policy-binding', f'autologx-gmail-push@{PROJECT}.iam.gserviceaccount.com',
       f'--member=serviceAccount:service-{NUMBER}@gcp-sa-pubsub.iam.gserviceaccount.com', '--role=roles/iam.serviceAccountTokenCreator')
    queues = gc('tasks', 'queues', 'list', f'--location={TASK_REGION}') or []
    if not any(row['name'].endswith('/autologx-microsoft-sync') for row in queues):
        gc('tasks', 'queues', 'create', 'autologx-microsoft-sync', f'--location={TASK_REGION}',
           '--max-concurrent-dispatches=2', '--max-dispatches-per-second=2', '--max-attempts=10', '--min-backoff=10s', '--max-backoff=300s')
    gc('tasks', 'queues', 'add-iam-policy-binding', 'autologx-microsoft-sync', f'--location={TASK_REGION}',
       f'--member=serviceAccount:{RUNTIME}', '--role=roles/cloudtasks.enqueuer')
    gc('iam', 'service-accounts', 'add-iam-policy-binding', f'autologx-ms-worker@{PROJECT}.iam.gserviceaccount.com',
       f'--member=serviceAccount:{RUNTIME}', '--role=roles/iam.serviceAccountUser')
    names = ['autologx-database-url', 'autologx-jwt-secret', 'autologx-encryption-key', 'autologx-meta-verify-token',
             'autologx-google-client-id', 'autologx-google-client-secret', 'autologx-microsoft-client-id',
             'autologx-microsoft-client-secret', 'autologx-meta-app-id', 'autologx-meta-app-secret']
    existing = {row['name'].split('/')[-1] for row in gc('secrets', 'list') or []}
    for name in names:
        if name not in existing:
            gc('secrets', 'create', name, '--replication-policy=user-managed', f'--locations={REGION}')
        gc('secrets', 'add-iam-policy-binding', name, f'--member=serviceAccount:{RUNTIME}', '--role=roles/secretmanager.secretAccessor')
        if name in ['autologx-jwt-secret', 'autologx-encryption-key', 'autologx-meta-verify-token']:
            versions = gc('secrets', 'versions', 'list', name) or []
            if not versions:
                add_secret(name, secrets.token_urlsafe(48))
        print(f'Secret container ready: {name}', flush=True)
    print('Foundation resources ready; provider secrets remain empty until configured.', flush=True)


def build():
    result = gc('builds', 'submit', str(ROOT), f'--config={ROOT / "infra/cloudbuild.yaml"}',
                f'--substitutions=_IMAGE={IMAGE}', f'--service-account=projects/{PROJECT}/serviceAccounts/{BUILD}',
                f'--gcs-source-staging-dir=gs://{BUCKET}/source', f'--region={REGION}', '--async')
    print(json.dumps({'buildId': result['id'], 'image': IMAGE}))


def deploy_setup():
    gc('run', 'deploy', 'autologx-backend', f'--region={REGION}', f'--image={IMAGE}',
       f'--service-account={RUNTIME}', '--allow-unauthenticated', '--min-instances=0', '--max-instances=3',
       '--cpu=1', '--memory=512Mi', '--concurrency=8', '--timeout=600',
       '--set-env-vars=AUTOLOGX_SETUP_MODE=true,NODE_ENV=production,FRONTEND_BASE_URL=https://app.autologx.com')
    service = gc('run', 'services', 'describe', 'autologx-backend', f'--region={REGION}')
    print(json.dumps({'backendUrl': service['status']['url'], 'mode': 'setup_pending'}))


def config_for(url):
    return {
        'NODE_ENV': 'production', 'BACKEND_BASE_URL': url, 'FRONTEND_BASE_URL': 'https://app.autologx.com',
        'GOOGLE_OAUTH_REDIRECT_URI': url + '/api/email-integrations/google/callback',
        'MICROSOFT_OAUTH_REDIRECT_URI': url + '/api/email-integrations/microsoft/callback',
        'MICROSOFT_GRAPH_NOTIFICATION_URL': url + '/api/webhooks/email/microsoft/notifications',
        'GOOGLE_PUBSUB_TOPIC': f'projects/{PROJECT}/topics/autologx-gmail-events',
        'GOOGLE_PUBSUB_SUBSCRIPTION': f'projects/{PROJECT}/subscriptions/autologx-gmail-push',
        'GOOGLE_PUBSUB_AUDIENCE': url + '/api/webhooks/email/google/pubsub',
        'GOOGLE_PUBSUB_PUSH_SERVICE_ACCOUNT': f'autologx-gmail-push@{PROJECT}.iam.gserviceaccount.com',
        'GMAIL_WORKER_AUDIENCE': url + '/workers/gmail',
        'GMAIL_WORKER_SERVICE_ACCOUNT': f'autologx-gmail-worker@{PROJECT}.iam.gserviceaccount.com',
        'MICROSOFT_WORKER_AUDIENCE': url + '/workers/microsoft',
        'MICROSOFT_WORKER_SERVICE_ACCOUNT': f'autologx-ms-worker@{PROJECT}.iam.gserviceaccount.com',
        'IMAP_WORKER_AUDIENCE': url + '/workers/imap',
        'IMAP_WORKER_SERVICE_ACCOUNT': f'autologx-imap-worker@{PROJECT}.iam.gserviceaccount.com',
        'MICROSOFT_TASK_QUEUE': f'projects/{PROJECT}/locations/{TASK_REGION}/queues/autologx-microsoft-sync',
        'MICROSOFT_OAUTH_TENANT_ID': 'common', 'META_GRAPH_VERSION': 'v25.0'
    }


def events():
    service = gc('run', 'services', 'describe', 'autologx-backend', f'--region={REGION}')
    url = service['status']['url']
    config = config_for(url)
    # Configuration is non-secret and reviewable. Setup mode stays enabled until
    # a real Neon connection exists and migrations have completed.
    gc('run', 'services', 'update', 'autologx-backend', f'--region={REGION}',
       '--update-env-vars=' + ','.join(f'{key}={value}' for key, value in config.items()))
    subscriptions = gc('pubsub', 'subscriptions', 'list') or []
    if not any(row['name'].endswith('/autologx-gmail-push') for row in subscriptions):
        gc('pubsub', 'subscriptions', 'create', 'autologx-gmail-push', '--topic=autologx-gmail-events',
           f'--push-endpoint={url}/api/webhooks/email/google/pubsub',
           f'--push-auth-service-account={config["GOOGLE_PUBSUB_PUSH_SERVICE_ACCOUNT"]}',
           f'--push-auth-token-audience={config["GOOGLE_PUBSUB_AUDIENCE"]}', '--ack-deadline=600',
           '--message-retention-duration=7d', '--expiration-period=never', '--min-retry-delay=10s', '--max-retry-delay=600s')
    jobs = [
        ('autologx-gmail-poll', '*/5 * * * *', 'gmail-poll', 'GMAIL'),
        ('autologx-gmail-watch-renew', '0 */6 * * *', 'gmail-watch/renew', 'GMAIL'),
        ('autologx-microsoft-poll', '*/5 * * * *', 'microsoft-poll', 'MICROSOFT'),
        ('autologx-microsoft-renew', '15 */6 * * *', 'microsoft-subscriptions/renew', 'MICROSOFT'),
        ('autologx-imap-poll', '*/5 * * * *', 'imap-poll', 'IMAP')
    ]
    existing = {row['name'].split('/')[-1] for row in gc('scheduler', 'jobs', 'list', f'--location={REGION}') or []}
    for name, schedule, endpoint, provider in jobs:
        if name not in existing:
            gc('scheduler', 'jobs', 'create', 'http', name, f'--location={REGION}', f'--schedule={schedule}',
               '--time-zone=Europe/Amsterdam', f'--uri={url}/api/workers/email/{endpoint}', '--http-method=POST',
               '--headers=Content-Type=application/json', '--message-body={}', '--attempt-deadline=600s',
               f'--oidc-service-account-email={config[provider + "_WORKER_SERVICE_ACCOUNT"]}',
               f'--oidc-token-audience={config[provider + "_WORKER_AUDIENCE"]}')
            gc('scheduler', 'jobs', 'pause', name, f'--location={REGION}')
        print(f'Scheduler prepared: {name} (new jobs paused until database activation)', flush=True)
    (ROOT / 'infra/deployment.json').write_text(json.dumps({'project': PROJECT, 'region': REGION, 'backendUrl': url,
        'frontendUrl': 'https://app.autologx.com', 'image': IMAGE, 'mode': 'setup_pending',
        'database': 'Neon — not connected', 'configuration': config}, indent=2) + '\n')
    print('Event resources prepared; scheduler jobs remain paused.', flush=True)


if __name__ == '__main__':
    phase = sys.argv[1] if len(sys.argv) > 1 else ''
    if phase not in ['foundation', 'build', 'deploy_setup', 'events']:
        raise SystemExit('Usage: python infra/provision.py foundation|build|deploy_setup|events')
    globals()[phase]()
