-- =============================================================================
-- VeloPitch - V1 Initial Schema (PostgreSQL 16)
-- Covers Core, Ledger (Double-Entry), Points, SheetSync, Outbox, Audit
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- -----------------------------------------------------------------------------
-- 1. Identity, Teams & Fields
-- -----------------------------------------------------------------------------
CREATE TABLE users (
    id                  UUID PRIMARY KEY,
    email               VARCHAR(255) NOT NULL,
    password_hash       VARCHAR(255) NOT NULL,
    full_name           VARCHAR(150) NOT NULL,
    phone               VARCHAR(30),
    role                VARCHAR(20)  NOT NULL CHECK (role IN ('PLAYER', 'OWNER', 'ADMIN')),
    status              VARCHAR(20)  NOT NULL CHECK (status IN ('ACTIVE', 'PENDING', 'LOCKED')),
    locked_reason       TEXT,
    consecutive_cancels INT          NOT NULL DEFAULT 0 CHECK (consecutive_cancels >= 0),
    cancel_warned_at    TIMESTAMPTZ,
    version             BIGINT       NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_users_email_lower ON users (LOWER(email));

CREATE TABLE refresh_tokens (
    id          UUID PRIMARY KEY,
    user_id     UUID         NOT NULL REFERENCES users(id),
    token_hash  VARCHAR(128) NOT NULL,
    expires_at  TIMESTAMPTZ  NOT NULL,
    revoked_at  TIMESTAMPTZ,
    user_agent  VARCHAR(255),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_refresh_tokens_hash ON refresh_tokens (token_hash);
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens (user_id);

CREATE TABLE owner_profiles (
    user_id         UUID PRIMARY KEY REFERENCES users(id),
    business_name   VARCHAR(200) NOT NULL,
    address         TEXT         NOT NULL,
    tax_code        VARCHAR(50),
    approval_status VARCHAR(20)  NOT NULL DEFAULT 'PENDING'
                    CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
    reject_reason   TEXT,
    approved_by     UUID         REFERENCES users(id),
    approved_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE teams (
    id            UUID PRIMARY KEY,
    owner_user_id UUID         NOT NULL REFERENCES users(id),
    name          VARCHAR(120) NOT NULL,
    district      VARCHAR(80)  NOT NULL,
    level         VARCHAR(20)  NOT NULL CHECK (level IN ('VUI', 'TRUNG_BINH', 'KHA', 'MANH')),
    logo_url      TEXT,
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_teams_owner_name UNIQUE (owner_user_id, name)
);

CREATE TABLE team_members (
    id         UUID PRIMARY KEY,
    team_id    UUID         NOT NULL REFERENCES teams(id),
    full_name  VARCHAR(150) NOT NULL,
    phone      VARCHAR(30),
    jersey_no  INT,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE fields (
    id            UUID PRIMARY KEY,
    owner_user_id UUID         NOT NULL REFERENCES users(id),
    name          VARCHAR(200) NOT NULL,
    address       TEXT         NOT NULL,
    district      VARCHAR(80)  NOT NULL,
    lat           DOUBLE PRECISION,
    lng           DOUBLE PRECISION,
    description   TEXT,
    phone_public  VARCHAR(30),
    images        JSONB        NOT NULL DEFAULT '[]'::jsonb,
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_fields_district ON fields (district);

CREATE TABLE pitches (
    id         UUID PRIMARY KEY,
    field_id   UUID         NOT NULL REFERENCES fields(id),
    name       VARCHAR(100) NOT NULL,
    pitch_type VARCHAR(20)  NOT NULL CHECK (pitch_type IN ('S5', 'S7', 'S11', 'FUTSAL')),
    is_active  BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_pitches_field_name UNIQUE (field_id, name)
);

-- -----------------------------------------------------------------------------
-- 2. Slots, Matches & Deposits
-- -----------------------------------------------------------------------------
CREATE TABLE slots (
    id            UUID PRIMARY KEY,
    pitch_id      UUID        NOT NULL REFERENCES pitches(id),
    start_at      TIMESTAMPTZ NOT NULL,
    end_at        TIMESTAMPTZ NOT NULL,
    price         BIGINT      NOT NULL CHECK (price > 0),
    status        VARCHAR(20) NOT NULL DEFAULT 'OPEN'
                  CHECK (status IN ('OPEN', 'HELD', 'CONFIRMED', 'CLOSED')),
    match_id      UUID,
    sheet_row_ref VARCHAR(64),
    source        VARCHAR(20) NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('SHEET', 'MANUAL')),
    row_hash      VARCHAR(64),
    version       BIGINT      NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_slots_time CHECK (end_at > start_at),
    CONSTRAINT excl_slots_no_overlap EXCLUDE USING gist (
        pitch_id WITH =,
        tstzrange(start_at, end_at, '[)') WITH &&
    ) WHERE (status <> 'CLOSED')
);
CREATE INDEX idx_slots_pitch_start ON slots (pitch_id, start_at);
CREATE INDEX idx_slots_status ON slots (status);

CREATE TABLE matches (
    id                   UUID PRIMARY KEY,
    code                 VARCHAR(12) NOT NULL UNIQUE,
    slot_id              UUID        NOT NULL REFERENCES slots(id),
    created_by_user_id   UUID        NOT NULL REFERENCES users(id),
    created_by_type      VARCHAR(20) NOT NULL CHECK (created_by_type IN ('PLAYER', 'OWNER')),
    team_a_id            UUID        REFERENCES teams(id),
    team_b_id            UUID        REFERENCES teams(id),
    split_a              INT         NOT NULL,
    split_b              INT         NOT NULL,
    total_price          BIGINT      NOT NULL CHECK (total_price > 0),
    deposit_each         BIGINT      NOT NULL CHECK (deposit_each > 0),
    status               VARCHAR(20) NOT NULL DEFAULT 'OPEN'
                         CHECK (status IN ('OPEN', 'MATCHED', 'CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED', 'EXPIRED')),
    note                 VARCHAR(200),
    pay_deadline_at      TIMESTAMPTZ,
    open_expires_at      TIMESTAMPTZ NOT NULL,
    cancelled_by_team_id UUID        REFERENCES teams(id),
    cancel_reason        TEXT,
    points_reserved      INT         NOT NULL DEFAULT 0 CHECK (points_reserved >= 0),
    points_charged       BOOLEAN     NOT NULL DEFAULT FALSE,
    owner_report         VARCHAR(10) CHECK (owner_report IN ('A', 'B', 'BOTH')),
    owner_reported_at    TIMESTAMPTZ,
    version              BIGINT      NOT NULL DEFAULT 0,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_matches_split CHECK (split_a >= 0 AND split_b >= 0 AND split_a + split_b = 10)
);
CREATE UNIQUE INDEX uq_matches_active_slot ON matches (slot_id)
    WHERE status IN ('OPEN', 'MATCHED', 'CONFIRMED');
CREATE INDEX idx_matches_status_open_exp ON matches (status, open_expires_at);
CREATE INDEX idx_matches_status_pay_dead ON matches (status, pay_deadline_at);

CREATE TABLE deposits (
    id                 UUID PRIMARY KEY,
    match_id           UUID        NOT NULL REFERENCES matches(id),
    team_id            UUID        NOT NULL REFERENCES teams(id),
    user_id            UUID        NOT NULL REFERENCES users(id),
    amount             BIGINT      NOT NULL CHECK (amount > 0),
    status             VARCHAR(20) NOT NULL DEFAULT 'WAITING'
                       CHECK (status IN ('WAITING', 'PAID', 'REFUNDED', 'FORFEITED', 'APPLIED', 'EXPIRED')),
    paid_at            TIMESTAMPTZ,
    method             VARCHAR(20) CHECK (method IN ('QR', 'WALLET')),
    payment_request_id UUID,
    version            BIGINT      NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_deposits_match_team UNIQUE (match_id, team_id)
);

CREATE TABLE match_events (
    id            UUID PRIMARY KEY,
    match_id      UUID        NOT NULL REFERENCES matches(id),
    type          VARCHAR(50) NOT NULL,
    actor_user_id UUID        REFERENCES users(id),
    payload       JSONB       NOT NULL DEFAULT '{}'::jsonb,
    at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_match_events_match ON match_events (match_id, at);

-- -----------------------------------------------------------------------------
-- 3. Payments, Wallet & Double-Entry Ledger
-- -----------------------------------------------------------------------------
CREATE TABLE point_packages (
    id         UUID PRIMARY KEY,
    name       VARCHAR(120) NOT NULL,
    points     INT          NOT NULL CHECK (points > 0),
    price      BIGINT       NOT NULL CHECK (price > 0),
    is_active  BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE payment_requests (
    id                UUID PRIMARY KEY,
    purpose           VARCHAR(20)  NOT NULL CHECK (purpose IN ('DEPOSIT', 'BUY_POINTS')),
    user_id           UUID         NOT NULL REFERENCES users(id),
    match_id          UUID         REFERENCES matches(id),
    deposit_id        UUID         REFERENCES deposits(id),
    points_package_id UUID         REFERENCES point_packages(id),
    amount            BIGINT       NOT NULL CHECK (amount > 0),
    gateway           VARCHAR(30)  NOT NULL,
    gateway_order_code VARCHAR(80) NOT NULL UNIQUE,
    qr_payload        TEXT,
    checkout_url      TEXT,
    status            VARCHAR(20)  NOT NULL DEFAULT 'PENDING'
                      CHECK (status IN ('PENDING', 'PAID', 'EXPIRED', 'FAILED', 'SUSPICIOUS')),
    expires_at        TIMESTAMPTZ  NOT NULL,
    paid_at           TIMESTAMPTZ,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_requests_status_exp ON payment_requests (status, expires_at);

CREATE TABLE webhook_events (
    id             UUID PRIMARY KEY,
    gateway        VARCHAR(30)  NOT NULL,
    gateway_txn_id VARCHAR(120) NOT NULL,
    raw_body       JSONB        NOT NULL,
    signature_ok   BOOLEAN      NOT NULL,
    processed_at   TIMESTAMPTZ,
    result         VARCHAR(50),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_webhook_gateway_txn UNIQUE (gateway, gateway_txn_id)
);

CREATE TABLE ledger_accounts (
    id            UUID PRIMARY KEY,
    code          VARCHAR(120) NOT NULL UNIQUE,
    type          VARCHAR(20)  NOT NULL CHECK (type IN ('ASSET', 'LIABILITY', 'REVENUE')),
    owner_user_id UUID         REFERENCES users(id),
    match_id      UUID         REFERENCES matches(id),
    team_id       UUID         REFERENCES teams(id),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE ledger_journals (
    id                  UUID PRIMARY KEY,
    kind                VARCHAR(40) NOT NULL,
    match_id            UUID        REFERENCES matches(id),
    reference_type      VARCHAR(40),
    reference_id        UUID,
    description         TEXT        NOT NULL,
    posted_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    reverses_journal_id UUID        REFERENCES ledger_journals(id)
);
CREATE INDEX idx_ledger_journals_match ON ledger_journals (match_id);

CREATE TABLE ledger_lines (
    id         UUID PRIMARY KEY,
    journal_id UUID   NOT NULL REFERENCES ledger_journals(id),
    account_id UUID   NOT NULL REFERENCES ledger_accounts(id),
    debit      BIGINT NOT NULL DEFAULT 0 CHECK (debit >= 0),
    credit     BIGINT NOT NULL DEFAULT 0 CHECK (credit >= 0),
    CONSTRAINT chk_ledger_one_side CHECK ((debit = 0 AND credit > 0) OR (credit = 0 AND debit > 0))
);
CREATE INDEX idx_ledger_lines_journal ON ledger_lines (journal_id);
CREATE INDEX idx_ledger_lines_account ON ledger_lines (account_id);

-- Enforce balanced double-entry journals on commit
CREATE OR REPLACE FUNCTION check_journal_balanced() RETURNS TRIGGER AS $$
DECLARE
    total_debit  BIGINT;
    total_credit BIGINT;
BEGIN
    SELECT COALESCE(SUM(debit), 0), COALESCE(SUM(credit), 0)
      INTO total_debit, total_credit
      FROM ledger_lines
     WHERE journal_id = NEW.journal_id;

    IF total_debit <> total_credit THEN
        RAISE EXCEPTION 'Unbalanced ledger journal %: debit=% credit=%',
            NEW.journal_id, total_debit, total_credit;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER trg_ledger_journal_balanced
    AFTER INSERT OR UPDATE OR DELETE ON ledger_lines
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION check_journal_balanced();

CREATE TABLE wallet_balances (
    user_id    UUID PRIMARY KEY REFERENCES users(id),
    balance    BIGINT      NOT NULL DEFAULT 0 CHECK (balance >= 0),
    version    BIGINT      NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE withdrawal_requests (
    id          UUID PRIMARY KEY,
    user_id     UUID        NOT NULL REFERENCES users(id),
    amount      BIGINT      NOT NULL CHECK (amount > 0),
    bank_info   TEXT        NOT NULL,
    status      VARCHAR(20) NOT NULL DEFAULT 'REQUESTED'
                CHECK (status IN ('REQUESTED', 'PAID', 'REJECTED')),
    handled_by  UUID        REFERENCES users(id),
    handled_at  TIMESTAMPTZ,
    note        TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE settlements (
    id            UUID PRIMARY KEY,
    owner_user_id UUID        NOT NULL REFERENCES users(id),
    period_start  DATE        NOT NULL,
    period_end    DATE        NOT NULL,
    total_amount  BIGINT      NOT NULL DEFAULT 0,
    status        VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PAID')),
    paid_at       TIMESTAMPTZ,
    note          TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE settlement_items (
    id            UUID PRIMARY KEY,
    settlement_id UUID   NOT NULL REFERENCES settlements(id),
    match_id      UUID   NOT NULL REFERENCES matches(id),
    amount        BIGINT NOT NULL
);

-- -----------------------------------------------------------------------------
-- 4. Owner Points
-- -----------------------------------------------------------------------------
CREATE TABLE point_accounts (
    owner_user_id    UUID PRIMARY KEY REFERENCES users(id),
    free_points      INT         NOT NULL DEFAULT 0 CHECK (free_points >= 0),
    paid_points      INT         NOT NULL DEFAULT 0 CHECK (paid_points >= 0),
    reserved_points  INT         NOT NULL DEFAULT 0 CHECK (reserved_points >= 0),
    free_reset_month DATE        NOT NULL DEFAULT date_trunc('month', now())::date,
    version          BIGINT      NOT NULL DEFAULT 0,
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE point_transactions (
    id                 UUID PRIMARY KEY,
    owner_user_id      UUID        NOT NULL REFERENCES users(id),
    type               VARCHAR(20) NOT NULL
                       CHECK (type IN ('MONTHLY_GRANT', 'PURCHASE', 'RESERVE', 'RELEASE', 'CHARGE', 'ADJUST')),
    points             INT         NOT NULL,
    from_free          INT         NOT NULL DEFAULT 0,
    from_paid          INT         NOT NULL DEFAULT 0,
    match_id           UUID        REFERENCES matches(id),
    payment_request_id UUID        REFERENCES payment_requests(id),
    note               TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 5. Sheet Sync, Outbox, Notifications, Blog, MCP & System
-- -----------------------------------------------------------------------------
CREATE TABLE sheet_connections (
    id                UUID PRIMARY KEY,
    owner_user_id     UUID         NOT NULL REFERENCES users(id),
    field_id          UUID         NOT NULL REFERENCES fields(id),
    spreadsheet_id    VARCHAR(128) NOT NULL,
    tab_name          VARCHAR(128) NOT NULL,
    google_email      VARCHAR(255),
    access_token_enc  TEXT         NOT NULL,
    refresh_token_enc TEXT         NOT NULL,
    token_expires_at  TIMESTAMPTZ,
    status            VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE'
                      CHECK (status IN ('ACTIVE', 'ERROR', 'REVOKED')),
    last_pull_at      TIMESTAMPTZ,
    last_error        TEXT,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE sheet_sync_logs (
    id            UUID PRIMARY KEY,
    connection_id UUID        NOT NULL REFERENCES sheet_connections(id),
    direction     VARCHAR(10) NOT NULL CHECK (direction IN ('PULL', 'PUSH')),
    rows_ok       INT         NOT NULL DEFAULT 0,
    rows_error    INT         NOT NULL DEFAULT 0,
    detail        JSONB       NOT NULL DEFAULT '{}'::jsonb,
    at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE outbox_events (
    id              UUID PRIMARY KEY,
    type            VARCHAR(30) NOT NULL CHECK (type IN ('SHEET_WRITE', 'EMAIL', 'NOTIFY')),
    payload         JSONB       NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                    CHECK (status IN ('PENDING', 'DONE', 'FAILED')),
    attempts        INT         NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_error      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_outbox_status_next ON outbox_events (status, next_attempt_at);

CREATE TABLE blog_posts (
    id                 UUID PRIMARY KEY,
    kind               VARCHAR(20)  NOT NULL CHECK (kind IN ('PLATFORM', 'FIELD', 'HOT_MATCHES')),
    slug               VARCHAR(200) NOT NULL UNIQUE,
    title              VARCHAR(255) NOT NULL,
    meta_description   VARCHAR(320),
    body_html          TEXT         NOT NULL,
    field_id           UUID         REFERENCES fields(id),
    generated_by_model VARCHAR(80),
    status             VARCHAR(20)  NOT NULL DEFAULT 'PUBLISHED'
                       CHECK (status IN ('PUBLISHED', 'UNPUBLISHED')),
    published_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_blog_posts_status_pub ON blog_posts (status, published_at);

CREATE TABLE notifications (
    id         UUID PRIMARY KEY,
    user_id    UUID         NOT NULL REFERENCES users(id),
    type       VARCHAR(50)  NOT NULL,
    title      VARCHAR(200) NOT NULL,
    body       TEXT         NOT NULL,
    link       VARCHAR(255),
    read_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user_read ON notifications (user_id, read_at);

CREATE TABLE mcp_api_keys (
    id            UUID PRIMARY KEY,
    owner_user_id UUID         NOT NULL REFERENCES users(id),
    key_hash      VARCHAR(128) NOT NULL UNIQUE,
    label         VARCHAR(100) NOT NULL,
    last_used_at  TIMESTAMPTZ,
    revoked_at    TIMESTAMPTZ,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE system_settings (
    key         VARCHAR(80) PRIMARY KEY,
    value       TEXT        NOT NULL,
    description TEXT,
    updated_by  UUID        REFERENCES users(id),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
    id            UUID PRIMARY KEY,
    actor_user_id UUID        REFERENCES users(id),
    action        VARCHAR(80) NOT NULL,
    entity_type   VARCHAR(60) NOT NULL,
    entity_id     VARCHAR(80),
    before_state  JSONB,
    after_state   JSONB,
    ip            VARCHAR(64),
    at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id);
