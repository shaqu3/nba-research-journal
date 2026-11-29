CREATE DATABASE nba_app;
USE nba_app;

CREATE TABLE player (
    player_id   INT          NOT NULL,
    name        VARCHAR(80)  NOT NULL,
    PRIMARY KEY (player_id)
);

CREATE TABLE player_position (
    player_id   INT          NOT NULL,
    position    VARCHAR(10)  NOT NULL,
    PRIMARY KEY (player_id, position),
    FOREIGN KEY (player_id) REFERENCES player (player_id) ON DELETE CASCADE,
    CHECK (position IN ('Guard', 'Forward', 'Center'))
);

CREATE TABLE team (
    team_id       INT          NOT NULL,
    name          VARCHAR(60)  NOT NULL,
    abbreviation  CHAR(3)      NOT NULL,
    PRIMARY KEY (team_id),
    UNIQUE (name),
    UNIQUE (abbreviation)
);

CREATE TABLE team_membership (
    player_id   INT   NOT NULL,
    start_date  DATE  NOT NULL,
    team_id     INT   NOT NULL,
    end_date    DATE  NULL,
    PRIMARY KEY (player_id, start_date),
    FOREIGN KEY (player_id) REFERENCES player (player_id) ON DELETE CASCADE,
    FOREIGN KEY (team_id)   REFERENCES team (team_id)     ON DELETE RESTRICT,
    CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE TABLE season (
    season_id  INT         NOT NULL,
    label      VARCHAR(7)  NOT NULL,
    PRIMARY KEY (season_id),
    UNIQUE (label)
);

CREATE TABLE arena (
    arena_id  INT          NOT NULL,
    name      VARCHAR(80)  NOT NULL,
    PRIMARY KEY (arena_id),
    UNIQUE (name)
);

CREATE TABLE game (
    game_id       INT          NOT NULL,
    scheduled_at  DATETIME     NOT NULL,
    game_type     VARCHAR(10)  NOT NULL,
    status        VARCHAR(10)  NOT NULL,
    home_team_id  INT          NOT NULL,
    away_team_id  INT          NOT NULL,
    season_id     INT          NOT NULL,
    arena_id      INT          NOT NULL,
    home_points   INT          NULL,
    away_points   INT          NULL,
    attendance    INT          NULL,
    PRIMARY KEY (game_id),
    FOREIGN KEY (home_team_id) REFERENCES team (team_id)     ON DELETE RESTRICT,
    FOREIGN KEY (away_team_id) REFERENCES team (team_id)     ON DELETE RESTRICT,
    FOREIGN KEY (season_id)    REFERENCES season (season_id) ON DELETE RESTRICT,
    FOREIGN KEY (arena_id)     REFERENCES arena (arena_id)   ON DELETE RESTRICT,
    CHECK (home_team_id <> away_team_id),
    CHECK (game_type IN ('Preseason', 'Regular', 'Playoff')),
    CHECK (status IN ('Scheduled', 'Final', 'Postponed')),
    CHECK (home_points IS NULL OR home_points >= 0),
    CHECK (away_points IS NULL OR away_points >= 0),
    CHECK (attendance IS NULL OR attendance >= 0),
    CHECK (status <> 'Final' OR (home_points IS NOT NULL AND away_points IS NOT NULL))
);

CREATE TABLE participation (
    player_id     INT          NOT NULL,
    game_id       INT          NOT NULL,
    team_id       INT          NOT NULL,
    role          VARCHAR(10)  NOT NULL,
    minutes       INT          NOT NULL,
    points        INT          NOT NULL,
    assists       INT          NOT NULL,
    rebounds      INT          NOT NULL,
    fg_made       INT          NOT NULL,
    fg_attempted  INT          NOT NULL,
    PRIMARY KEY (player_id, game_id),
    FOREIGN KEY (player_id) REFERENCES player (player_id) ON DELETE CASCADE,
    FOREIGN KEY (game_id)   REFERENCES game (game_id)     ON DELETE CASCADE,
    FOREIGN KEY (team_id)   REFERENCES team (team_id)     ON DELETE RESTRICT,
    CHECK (role IN ('Starter', 'Substitute')),
    CHECK (minutes BETWEEN 0 AND 65),
    CHECK (points >= 0 AND assists >= 0 AND rebounds >= 0),
    CHECK (fg_made >= 0 AND fg_made <= fg_attempted)
);

CREATE TABLE court_area_shot (
    player_id        INT          NOT NULL,
    game_id          INT          NOT NULL,
    area             VARCHAR(15)  NOT NULL,
    three_made       INT          NOT NULL,
    three_attempted  INT          NOT NULL,
    PRIMARY KEY (player_id, game_id, area),
    FOREIGN KEY (player_id, game_id)
        REFERENCES participation (player_id, game_id) ON DELETE CASCADE,
    CHECK (area IN ('Left corner', 'Right corner', 'Left wing', 'Right wing', 'Top of key')),
    CHECK (three_made >= 0 AND three_made <= three_attempted)
);

CREATE TABLE injury (
    injury_id      INT           NOT NULL,
    player_id      INT           NOT NULL,
    description    VARCHAR(100)  NOT NULL,
    report_date    DATE          NOT NULL,
    severity       VARCHAR(10)   NULL,
    recovery_date  DATE          NULL,
    PRIMARY KEY (injury_id),
    FOREIGN KEY (player_id) REFERENCES player (player_id) ON DELETE CASCADE,
    CHECK (severity IS NULL OR severity IN ('Mild', 'Moderate', 'Severe')),
    CHECK (recovery_date IS NULL OR recovery_date >= report_date)
);

CREATE TABLE app_user (
    user_id       INT          NOT NULL,
    display_name  VARCHAR(40)  NOT NULL,
    PRIMARY KEY (user_id)
);

CREATE TABLE prediction (
    prediction_id    INT       NOT NULL,
    user_id          INT       NOT NULL,
    game_id          INT       NOT NULL,
    created_at       DATETIME  NOT NULL,
    reasoning        TEXT      NOT NULL,
    winner_team_id   INT       NULL,
    player_id        INT       NULL,
    expected_points  INT       NULL,
    PRIMARY KEY (prediction_id),
    FOREIGN KEY (user_id)        REFERENCES app_user (user_id) ON DELETE CASCADE,
    FOREIGN KEY (game_id)        REFERENCES game (game_id)     ON DELETE CASCADE,
    FOREIGN KEY (winner_team_id) REFERENCES team (team_id)     ON DELETE RESTRICT,
    FOREIGN KEY (player_id)      REFERENCES player (player_id) ON DELETE RESTRICT,
    CHECK (expected_points IS NULL OR expected_points >= 0),
    CHECK (
        (winner_team_id IS NOT NULL AND player_id IS NULL AND expected_points IS NULL)
     OR (winner_team_id IS NULL AND player_id IS NOT NULL AND expected_points IS NOT NULL)
    )
);

DELIMITER $$

CREATE TRIGGER membership_no_overlap_ins
BEFORE INSERT ON team_membership
FOR EACH ROW
BEGIN
    IF EXISTS (
        SELECT 1 FROM team_membership m
        WHERE m.player_id = NEW.player_id
          AND m.start_date <= COALESCE(NEW.end_date, '9999-12-31')
          AND COALESCE(m.end_date, '9999-12-31') >= NEW.start_date
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'R11: player already belongs to a team on these dates';
    END IF;
END$$

CREATE TRIGGER membership_no_overlap_upd
BEFORE UPDATE ON team_membership
FOR EACH ROW
BEGIN
    IF EXISTS (
        SELECT 1 FROM team_membership m
        WHERE m.player_id = NEW.player_id
          AND m.start_date <> OLD.start_date
          AND m.start_date <= COALESCE(NEW.end_date, '9999-12-31')
          AND COALESCE(m.end_date, '9999-12-31') >= NEW.start_date
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'R11: player already belongs to a team on these dates';
    END IF;
END$$

CREATE TRIGGER participation_team_in_game
BEFORE INSERT ON participation
FOR EACH ROW
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM game g
        WHERE g.game_id = NEW.game_id
          AND NEW.team_id IN (g.home_team_id, g.away_team_id)
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'R14: participation team did not play in this game';
    END IF;
END$$

CREATE TRIGGER prediction_winner_in_game
BEFORE INSERT ON prediction
FOR EACH ROW
BEGIN
    IF NEW.winner_team_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM game g
        WHERE g.game_id = NEW.game_id
          AND NEW.winner_team_id IN (g.home_team_id, g.away_team_id)
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'R19: predicted winner does not play in this game';
    END IF;
END$$

DELIMITER ;
