CREATE TABLE IF NOT EXISTS ticket_history (
    id          BIGINT UNSIGNED                                          NOT NULL AUTO_INCREMENT,
    ticket_id   BIGINT UNSIGNED                                          NOT NULL,
    event_type  ENUM ('CREATED', 'STATUS_CHANGED', 'COMMENT', 'ASSIGNED') NOT NULL,
    from_status ENUM ('PENDING', 'IN_PROGRESS', 'RESOLVED')              NULL,
    to_status   ENUM ('PENDING', 'IN_PROGRESS', 'RESOLVED')              NULL,
    comment     VARCHAR(2000)                                            NULL,
    actor       VARCHAR(100)                                             NOT NULL,
    created_at  DATETIME(6)                                              NOT NULL,
    PRIMARY KEY (id),
    KEY ix_ticket_history_ticket (ticket_id, id),
    CONSTRAINT fk_ticket_history_ticket
        FOREIGN KEY (ticket_id) REFERENCES tickets (id) ON DELETE RESTRICT,
    -- <=> instead of = because a CHECK passes when its result is NULL.
    CONSTRAINT ck_ticket_history_event CHECK (
        (event_type = 'CREATED' AND from_status IS NULL AND to_status <=> 'PENDING' AND comment IS NULL)
        OR (event_type = 'STATUS_CHANGED' AND from_status IS NOT NULL AND to_status IS NOT NULL)
        OR (event_type IN ('COMMENT', 'ASSIGNED') AND from_status IS NULL AND to_status IS NULL
            AND comment IS NOT NULL AND TRIM(comment) <> '')
    )
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
