-- Only the dedicated model quota principal needs SELECT and UPDATE on this row.
CREATE TABLE agent_model_budget (
 id TINYINT PRIMARY KEY,
 revision BIGINT NOT NULL,
 ledger MEDIUMTEXT NOT NULL
) ENGINE=InnoDB;
INSERT INTO agent_model_budget(id,revision,ledger)
 VALUES(1,0,'{"day":"","attempts":[],"recent":[],"stopped":false}');
