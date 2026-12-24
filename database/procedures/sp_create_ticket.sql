-- Creates a ticket and its CREATED event. Returns the new ticket id.
CREATE PROCEDURE sp_create_ticket(
    IN p_title VARCHAR(120) CHARACTER SET utf8mb4,
    IN p_asset_code VARCHAR(30) CHARACTER SET utf8mb4,
    IN p_description VARCHAR(2000) CHARACTER SET utf8mb4,
    IN p_reported_by VARCHAR(100) CHARACTER SET utf8mb4
)
BEGIN
    DECLARE v_ticket_id BIGINT UNSIGNED;
    DECLARE v_now DATETIME(6) DEFAULT UTC_TIMESTAMP(6);

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    INSERT INTO tickets (title, asset_code, description, status, reported_by, created_at, updated_at)
    VALUES (p_title, p_asset_code, p_description, 'PENDING', p_reported_by, v_now, v_now);
    SET v_ticket_id = LAST_INSERT_ID();

    INSERT INTO ticket_history (ticket_id, event_type, to_status, actor, created_at)
    VALUES (v_ticket_id, 'CREATED', 'PENDING', p_reported_by, v_now);

    COMMIT;

    SELECT v_ticket_id AS id;
END
