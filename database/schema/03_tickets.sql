CREATE TABLE IF NOT EXISTS tickets (
    id                   BIGINT UNSIGNED                             NOT NULL AUTO_INCREMENT,
    title                VARCHAR(120)                                NOT NULL,
    asset_code           VARCHAR(30)                                 NOT NULL,
    description          VARCHAR(2000)                               NOT NULL,
    status               ENUM ('PENDING', 'IN_PROGRESS', 'RESOLVED') NOT NULL DEFAULT 'PENDING',
    diagnosis            VARCHAR(2000)                               NULL,
    reported_by          VARCHAR(100)                                NOT NULL,
    assigned_operator_id BIGINT UNSIGNED                             NULL,
    created_at           DATETIME(6)                                 NOT NULL,
    updated_at           DATETIME(6)                                 NOT NULL,
    resolved_at          DATETIME(6)                                 NULL,
    PRIMARY KEY (id),
    KEY ix_tickets_status_created (status, created_at),
    KEY ix_tickets_created (created_at),
    KEY ix_tickets_operator (assigned_operator_id),
    CONSTRAINT fk_tickets_operator
        FOREIGN KEY (assigned_operator_id) REFERENCES operators (id) ON DELETE RESTRICT,
    CONSTRAINT ck_tickets_diagnosis CHECK ((status = 'RESOLVED') = (diagnosis IS NOT NULL)),
    CONSTRAINT ck_tickets_diagnosis_text CHECK (TRIM(diagnosis) <> ''),
    CONSTRAINT ck_tickets_resolved_at CHECK ((status = 'RESOLVED') = (resolved_at IS NOT NULL))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
