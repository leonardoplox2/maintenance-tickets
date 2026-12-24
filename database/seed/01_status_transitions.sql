INSERT IGNORE INTO status_transitions (from_status, to_status, requires_comment)
VALUES ('PENDING', 'IN_PROGRESS', FALSE),
       ('IN_PROGRESS', 'RESOLVED', TRUE),
       ('RESOLVED', 'IN_PROGRESS', TRUE);
