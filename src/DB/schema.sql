-- MyMovies PostgreSQL Schema (Schema-Isolated)
-- Placeholder {{SCHEMA}} is replaced with validated DB_SCHEMA (default: mymovies)

CREATE SCHEMA IF NOT EXISTS {{SCHEMA}};

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.admin (
    username VARCHAR(50) PRIMARY KEY,
    password VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.genre (
    id SERIAL PRIMARY KEY,
    title VARCHAR(50) UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.language (
    id SERIAL PRIMARY KEY,
    title VARCHAR(50) UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.award (
    id SERIAL PRIMARY KEY,
    title VARCHAR(50) NOT NULL,
    awarddescription VARCHAR(100) NOT NULL,
    awardreciever VARCHAR(10) NOT NULL CHECK (awardreciever IN ('Actor', 'Director', 'Movie'))
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(30) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    bio VARCHAR(500),
    avatar TEXT,
    password VARCHAR(100) NOT NULL,
    creationdate TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.movie (
    id SERIAL PRIMARY KEY,
    title VARCHAR(150) NOT NULL,
    duration INTEGER NOT NULL,
    coverphoto TEXT NOT NULL,
    poster TEXT NOT NULL,
    description TEXT NOT NULL,
    releasedate DATE NOT NULL,
    country VARCHAR(80) NOT NULL,
    language VARCHAR(50) NOT NULL REFERENCES {{SCHEMA}}.language(title) ON UPDATE CASCADE,
    avgrating NUMERIC(3,1) DEFAULT 0
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.celeb (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    avatar TEXT NOT NULL,
    bio TEXT,
    country VARCHAR(80) NOT NULL,
    gender VARCHAR(20) NOT NULL CHECK (gender IN ('Male', 'Female', 'Other'))
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.movie_genre (
    movieid INTEGER REFERENCES {{SCHEMA}}.movie(id) ON DELETE CASCADE,
    genreid INTEGER REFERENCES {{SCHEMA}}.genre(id) ON DELETE CASCADE,
    PRIMARY KEY (movieid, genreid)
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.movie_celeb (
    movieid INTEGER REFERENCES {{SCHEMA}}.movie(id) ON DELETE CASCADE,
    celebid INTEGER REFERENCES {{SCHEMA}}.celeb(id) ON DELETE CASCADE,
    celebtype VARCHAR(10) NOT NULL CHECK (celebtype IN ('Actor', 'Director')),
    role VARCHAR(100) NOT NULL,
    PRIMARY KEY (movieid, celebid, celebtype, role)
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.movie_award (
    movieid INTEGER REFERENCES {{SCHEMA}}.movie(id) ON DELETE CASCADE,
    awardid INTEGER REFERENCES {{SCHEMA}}.award(id) ON DELETE CASCADE,
    recievedate INTEGER NOT NULL,
    PRIMARY KEY (movieid, awardid, recievedate)
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.celeb_award (
    movieid INTEGER REFERENCES {{SCHEMA}}.movie(id) ON DELETE CASCADE,
    celebid INTEGER REFERENCES {{SCHEMA}}.celeb(id) ON DELETE CASCADE,
    awardid INTEGER REFERENCES {{SCHEMA}}.award(id) ON DELETE CASCADE,
    recievedate INTEGER NOT NULL,
    PRIMARY KEY (movieid, celebid, awardid, recievedate)
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.watchlist (
    movieid INTEGER REFERENCES {{SCHEMA}}.movie(id) ON DELETE CASCADE,
    userid INTEGER REFERENCES {{SCHEMA}}.users(id) ON DELETE CASCADE,
    addeddate TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (movieid, userid)
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.watchhistory (
    movieid INTEGER REFERENCES {{SCHEMA}}.movie(id) ON DELETE CASCADE,
    userid INTEGER REFERENCES {{SCHEMA}}.users(id) ON DELETE CASCADE,
    addeddate TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (movieid, userid)
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.user_review (
    movieid INTEGER REFERENCES {{SCHEMA}}.movie(id) ON DELETE CASCADE,
    userid INTEGER REFERENCES {{SCHEMA}}.users(id) ON DELETE CASCADE,
    heading VARCHAR(500),
    content TEXT,
    rating NUMERIC(3,1) NOT NULL CHECK (rating >= 0 AND rating <= 10),
    addeddate TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (movieid, userid)
);

CREATE TABLE IF NOT EXISTS {{SCHEMA}}.session (
    sid VARCHAR NOT NULL PRIMARY KEY,
    sess JSON NOT NULL,
    expire TIMESTAMPTZ(6) NOT NULL
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_{{SCHEMA}}_movie_genre_genreid
    ON {{SCHEMA}}.movie_genre(genreid);

CREATE INDEX IF NOT EXISTS idx_{{SCHEMA}}_movie_celeb_celebid
    ON {{SCHEMA}}.movie_celeb(celebid);

CREATE INDEX IF NOT EXISTS idx_{{SCHEMA}}_watchhistory_user_date
    ON {{SCHEMA}}.watchhistory(userid, addeddate DESC);

CREATE INDEX IF NOT EXISTS idx_{{SCHEMA}}_watchlist_user_date
    ON {{SCHEMA}}.watchlist(userid, addeddate DESC);

CREATE INDEX IF NOT EXISTS idx_{{SCHEMA}}_user_review_movieid
    ON {{SCHEMA}}.user_review(movieid);

CREATE INDEX IF NOT EXISTS idx_{{SCHEMA}}_session_expire
    ON {{SCHEMA}}.session(expire);

-- Trigger to keep movie.avgrating synchronized with user_review
CREATE OR REPLACE FUNCTION {{SCHEMA}}.update_movie_avg_rating()
RETURNS TRIGGER AS $$
DECLARE
    target_movie_id INTEGER;
BEGIN
    IF TG_OP = 'DELETE' THEN
        target_movie_id := OLD.movieid;
    ELSE
        target_movie_id := NEW.movieid;
    END IF;

    UPDATE {{SCHEMA}}.movie
    SET avgrating = COALESCE(
        (SELECT ROUND(AVG(rating), 1) FROM {{SCHEMA}}.user_review WHERE movieid = target_movie_id),
        0
    )
    WHERE id = target_movie_id;

    IF TG_OP = 'UPDATE' AND OLD.movieid IS DISTINCT FROM NEW.movieid THEN
        UPDATE {{SCHEMA}}.movie
        SET avgrating = COALESCE(
            (SELECT ROUND(AVG(rating), 1) FROM {{SCHEMA}}.user_review WHERE movieid = OLD.movieid),
            0
        )
        WHERE id = OLD.movieid;
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_movie_avg_rating ON {{SCHEMA}}.user_review;

CREATE TRIGGER trg_update_movie_avg_rating
    AFTER INSERT OR UPDATE OR DELETE ON {{SCHEMA}}.user_review
    FOR EACH ROW
    EXECUTE FUNCTION {{SCHEMA}}.update_movie_avg_rating();
