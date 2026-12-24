-- Adds a comment to the ticket history. Returns the new event id. Errors: TICKET_NOT_FOUND.
CREATE PROCEDURE sp_add_ticket_comment(
    IN p_ticket_id BIGINT UNSIGNED,
    IN p_comment VARCHAR(2000) CHARACTER SET utf8mb4,
    IN p_actor VARCHAR(100) CHARACTER SET utf8mb4
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM tickets WHERE id = p_ticket_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'TICKET_NOT_FOUND';
    END IF;

    INSERT INTO ticket_history (ticket_id, event_type, comment, actor, created_at)
    VALUES (p_ticket_id, 'COMMENT', TRIM(p_comment), p_actor, UTC_TIMESTAMP(6));

    COMMIT;

    SELECT LAST_INSERT_ID() AS id;
END
