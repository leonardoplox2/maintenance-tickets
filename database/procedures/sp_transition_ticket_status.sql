-- Moves a ticket to another status and records it in the history, or changes nothing.
-- Errors: TICKET_NOT_FOUND, INVALID_TRANSITION, DIAGNOSIS_REQUIRED, REASON_REQUIRED.
CREATE PROCEDURE sp_transition_ticket_status(
    IN p_ticket_id BIGINT UNSIGNED,
    IN p_to_status VARCHAR(20) CHARACTER SET utf8mb4,
    IN p_comment VARCHAR(2000) CHARACTER SET utf8mb4,
    IN p_actor VARCHAR(100) CHARACTER SET utf8mb4
)
BEGIN
    DECLARE v_from_status VARCHAR(20) CHARACTER SET utf8mb4;
    DECLARE v_requires_comment BOOLEAN;
    DECLARE v_comment VARCHAR(2000) CHARACTER SET utf8mb4 DEFAULT NULLIF(TRIM(p_comment), '');
    DECLARE v_now DATETIME(6);

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    -- The lock makes a simultaneous request wait here and then read the new status.
    SELECT status INTO v_from_status FROM tickets WHERE id = p_ticket_id FOR UPDATE;
    IF v_from_status IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'TICKET_NOT_FOUND';
    END IF;

    SELECT requires_comment INTO v_requires_comment
    FROM status_transitions
    WHERE from_status = v_from_status AND to_status = p_to_status;
    IF v_requires_comment IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'INVALID_TRANSITION';
    END IF;

    IF v_requires_comment AND v_comment IS NULL THEN
        IF p_to_status = 'RESOLVED' THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'DIAGNOSIS_REQUIRED';
        ELSE
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'REASON_REQUIRED';
        END IF;
    END IF;

    -- Read the clock after the wait, so events keep their real order.
    SET v_now = UTC_TIMESTAMP(6);

    UPDATE tickets
    SET status      = p_to_status,
        diagnosis   = IF(p_to_status = 'RESOLVED', v_comment, NULL),
        resolved_at = IF(p_to_status = 'RESOLVED', v_now, NULL),
        updated_at  = v_now
    WHERE id = p_ticket_id;

    INSERT INTO ticket_history (ticket_id, event_type, from_status, to_status, comment, actor, created_at)
    VALUES (p_ticket_id, 'STATUS_CHANGED', v_from_status, p_to_status, v_comment, p_actor, v_now);

    COMMIT;
END
