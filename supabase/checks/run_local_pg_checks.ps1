# Runs SENTINEL SQL migrations, real PostgreSQL RLS/trigger/retention checks,
# full reverse rollback, and clean re-apply against an ephemeral local PostgreSQL 18 cluster.
$ErrorActionPreference = "Stop"

$pgBin = "C:\Program Files\PostgreSQL\18\bin"
$initdb = Join-Path $pgBin "initdb.exe"
$pgCtl  = Join-Path $pgBin "pg_ctl.exe"
$psql   = Join-Path $pgBin "psql.exe"

if (-not (Test-Path $psql)) {
    throw "PostgreSQL 18 bin not found at $pgBin"
}

$workDir = Join-Path $env:TEMP ("sentinel_pg_check_" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
$dataDir = Join-Path $workDir "data"
$logFile = Join-Path $workDir "pg.log"
$port    = 55432

New-Item -ItemType Directory -Path $workDir -Force | Out-Null

try {
    Write-Host "==> Initializing ephemeral PostgreSQL 18 cluster at $dataDir"
    & $initdb -D $dataDir -U postgres --auth=trust --encoding=UTF8 --no-locale | Out-Null

    Write-Host "==> Starting PostgreSQL on 127.0.0.1:$port"
    & $pgCtl -D $dataDir -l $logFile -o "-p $port -c listen_addresses=127.0.0.1" start
    if ($LASTEXITCODE -ne 0) {
        if (Test-Path $logFile) { Get-Content $logFile }
        throw "pg_ctl failed to start PostgreSQL"
    }

    function Invoke-PsqlFile([string]$FilePath) {
        & $psql -h 127.0.0.1 -p $port -U postgres -d postgres -v ON_ERROR_STOP=1 -f $FilePath
        if ($LASTEXITCODE -ne 0) { throw "psql failed on $FilePath" }
    }

    function Invoke-PsqlCmd([string]$Sql) {
        & $psql -h 127.0.0.1 -p $port -U postgres -d postgres -v ON_ERROR_STOP=1 -c $Sql
        if ($LASTEXITCODE -ne 0) { throw "psql command failed" }
    }

    Write-Host "==> Bootstrapping minimal Supabase auth/storage shims"
    $shimSql = @'
CREATE ROLE anon NOLOGIN NOINHERIT;
CREATE ROLE authenticated NOLOGIN NOINHERIT;
CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE auth.users (
    id uuid PRIMARY KEY,
    raw_app_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, service_role;

CREATE SCHEMA IF NOT EXISTS storage;
CREATE TABLE storage.buckets (
    id text PRIMARY KEY,
    name text NOT NULL,
    public boolean NOT NULL DEFAULT false,
    file_size_limit bigint,
    allowed_mime_types text[]
);
CREATE TABLE storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text NOT NULL REFERENCES storage.buckets(id),
    name text NOT NULL
);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS
$$ SELECT string_to_array(name, '/') $$;
GRANT USAGE ON SCHEMA storage TO authenticated, service_role;
'@
    Invoke-PsqlCmd $shimSql

    Write-Host "==> Applying migrations 1, 2, 3, 5 (note: migration 4 uses Supabase pgvector C extension)"
    Invoke-PsqlFile "supabase\migrations\20261221000001_core_schema.sql"
    Invoke-PsqlFile "supabase\migrations\20261221000002_grants_rls_storage.sql"
    Invoke-PsqlFile "supabase\migrations\20261221000003_retention_and_deletion.sql"
    Invoke-PsqlFile "supabase\migrations\20261221000005_seed_playbooks.sql"

    Write-Host "==> Running real PostgreSQL RLS, constraint, trigger, and retention checks"
    Invoke-PsqlFile "supabase\checks\verify_schema_and_rls.sql"

    Write-Host "==> Testing reverse rollbacks (5 -> 3 -> 2 -> 1)"
    Invoke-PsqlFile "supabase\rollbacks\20261221000005_seed_playbooks.down.sql"
    Invoke-PsqlFile "supabase\rollbacks\20261221000003_retention_and_deletion.down.sql"
    Invoke-PsqlFile "supabase\rollbacks\20261221000002_grants_rls_storage.down.sql"
    Invoke-PsqlFile "supabase\rollbacks\20261221000001_core_schema.down.sql"

    $remaining = (& $psql -h 127.0.0.1 -p $port -U postgres -d postgres -t -A -c "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'").Trim()
    if ($remaining -ne "0") {
        throw "Rollback left $remaining table(s) in public schema!"
    }
    Write-Host "PASS [Rollback]: 0 tables remaining after full rollback."

    Write-Host "==> Re-applying migrations 1, 2, 3, 5 cleanly after rollback"
    Invoke-PsqlFile "supabase\migrations\20261221000001_core_schema.sql"
    Invoke-PsqlFile "supabase\migrations\20261221000002_grants_rls_storage.sql"
    Invoke-PsqlFile "supabase\migrations\20261221000003_retention_and_deletion.sql"
    Invoke-PsqlFile "supabase\migrations\20261221000005_seed_playbooks.sql"
    Write-Host "PASS [Re-apply]: Clean re-apply succeeded with 0 errors."
}
finally {
    if (Test-Path (Join-Path $dataDir "postmaster.pid")) {
        Write-Host "==> Stopping ephemeral PostgreSQL cluster"
        & $pgCtl -D $dataDir -m fast stop | Out-Null
    }
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $workDir
}
