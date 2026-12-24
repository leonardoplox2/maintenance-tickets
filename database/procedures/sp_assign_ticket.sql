-- Assigns a ticket to an operator, or unassigns it when p_operator_id is NULL.
-- Assigning the current operator again does nothing. Errors: TICKET_NOT_FOUND, OPERATOR_NOT_FOUND.
CREATE PROCEDURE sp_assign_ticket(
    IN p_ticket_id BIGINT UNSIGNED,
    IN p_operator_id BIGINT UNSIGNED,
    IN p_actor VARCHAR(100) CHARACTER SET utf8mb4
)
BEGIN
    DECLARE v_ticket_id BIGINT UNSIGNED;
    DECLARE v_current_operator_id BIGINT UNSIGNED;
    DECLARE v_operator_name VARCHAR(100) CHARACTER SET utf8mb4;
    DECLARE v_now DATETIME(6);

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    SELECT id, assigned_operator_id INTO v_ticket_id, v_current_operator_id
    FROM tickets WHERE id = p_ticket_id FOR UPDATE;
    IF v_ticket_id IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'TICKET_NOT_FOUND';
    END IF;

    IF p_operator_id IS NOT NULL THEN
        SELECT name INTO v_operator_name FROM operators WHERE id = p_operator_id;
        IF v_operator_name IS NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'OPERATOR_NOT_FOUND';
        END IF;
    END IF;

    IF NOT (p_operator_id <=> v_current_operator_id) THEN
        SET v_now = UTC_TIMESTAMP(6);

        UPDATE tickets SET assigned_operator_id = p_operator_id, updated_at = v_now WHERE id = p_ticket_id;

        INSERT INTO ticket_history (ticket_id, event_type, comment, actor, created_at)
        VALUES (p_ticket_id, 'ASSIGNED', IFNULL(CONCAT('Assigned to ', v_operator_name), 'Unassigned'), p_actor, v_now);
    END IF;

    COMMIT;
END
