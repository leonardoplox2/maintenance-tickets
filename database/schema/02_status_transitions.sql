CREATE TABLE IF NOT EXISTS status_transitions (
    from_status      ENUM ('PENDING', 'IN_PROGRESS', 'RESOLVED') NOT NULL,
    to_status        ENUM ('PENDING', 'IN_PROGRESS', 'RESOLVED') NOT NULL,
    requires_comment BOOLEAN                                     NOT NULL,
    PRIMARY KEY (from_status, to_status)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
