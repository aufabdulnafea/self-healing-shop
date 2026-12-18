#!/usr/bin/env bash
# One-time GlitchTip setup: admin user, API token, org, team, project, DSN, webhook alert.
# Appends GLITCHTIP_* values to .env. Safe to re-run: skips when GLITCHTIP_TOKEN is already set.
set -euo pipefail
cd "$(dirname "$0")/.."
touch .env
grep -q '^GLITCHTIP_TOKEN=' .env && { echo "already bootstrapped (.env has GLITCHTIP_TOKEN)"; exit 0; }

EMAIL=admin@example.com
PASS=$(openssl rand -hex 12)
ORG=demo PROJECT=shop URL=http://localhost:8000
WEBHOOK=${FIXER_WEBHOOK_URL:-http://host.docker.internal:4000/glitchtip}

docker compose exec -T -e DJANGO_SUPERUSER_EMAIL=$EMAIL -e DJANGO_SUPERUSER_PASSWORD=$PASS \
  glitchtip ./manage.py createsuperuser --noinput >/dev/null
# 65535 = every scope bit of APIToken.scopes
TOKEN=$(docker compose exec -T glitchtip ./manage.py shell -c "
from apps.api_tokens.models import APIToken
from django.contrib.auth import get_user_model
u = get_user_model().objects.get(email='$EMAIL')
print(APIToken.objects.create(user=u, label='fixer', scopes=65535).token)" | tail -1)

api() { curl -sf -X "$1" "$URL/api/0/$2" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' ${3:+-d "$3"}; }
api POST organizations/ "{\"name\":\"$ORG\"}" >/dev/null
api POST organizations/$ORG/teams/ '{"slug":"web"}' >/dev/null
api POST teams/$ORG/web/projects/ "{\"name\":\"$PROJECT\",\"platform\":\"javascript-nextjs\"}" >/dev/null
DSN=$(api GET projects/$ORG/$PROJECT/keys/ | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s)[0].dsn.public))')
# Alert on the first event of each issue.
api POST projects/$ORG/$PROJECT/alerts/ \
  "{\"name\":\"ai-fixer\",\"timespanMinutes\":1,\"quantity\":1,\"alertRecipients\":[{\"recipientType\":\"webhook\",\"url\":\"$WEBHOOK\"}]}" >/dev/null

cat >> .env <<ENV
GLITCHTIP_URL=$URL
GLITCHTIP_ADMIN_EMAIL=$EMAIL
GLITCHTIP_ADMIN_PASSWORD=$PASS
GLITCHTIP_TOKEN=$TOKEN
GLITCHTIP_ORG=$ORG
GLITCHTIP_PROJECT=$PROJECT
NEXT_PUBLIC_SENTRY_DSN=$DSN
ENV
echo "GlitchTip ready at $URL (login $EMAIL / see .env). DSN: $DSN"
