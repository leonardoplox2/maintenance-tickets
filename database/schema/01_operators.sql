CREATE TABLE IF NOT EXISTS operators (
    id    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name  VARCHAR(100)    NOT NULL,
    email VARCHAR(255)    NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_operators_email (email)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
