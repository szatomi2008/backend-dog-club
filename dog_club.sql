SET NAMES utf8mb4;

DROP DATABASE IF EXISTS dog_club;
CREATE DATABASE dog_club
    DEFAULT CHARACTER SET utf8mb4
    COLLATE utf8mb4_hungarian_ci;
USE dog_club;

CREATE TABLE owners (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(120) UNIQUE,
    phone VARCHAR(20) NULL,
    city VARCHAR(80) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE dogs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    is_girl TINYINT(1) NOT NULL DEFAULT 0,
    born_at DATE NOT NULL,
    breed VARCHAR(60) NULL,
    weight_kg DECIMAL(4,1) NULL,
    color VARCHAR(30) NULL,
    adopted_at DATE NULL,
    owner_id INT NULL,
    CONSTRAINT fk_dogs_owner
        FOREIGN KEY (owner_id) REFERENCES owners(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE
) ENGINE=InnoDB;

INSERT INTO owners (name, email, phone, city) VALUES
    ('Kovács Béla', 'bela.kovacs@example.hu', '+36 30 111 2233', 'Szeged'),
    ('Nagy Erzsébet', 'erzsi.nagy@example.hu', '+36 20 444 5566', 'Budapest'),
    ('Tóth Gábor', 'gabor.toth@example.hu', NULL, 'Debrecen'),
    ('Szabó Ildikó', 'ildiko.szabo@example.hu', '+36 70 777 8899', 'Pécs'),
    ('Horváth Zoltán', 'zoli.horvath@example.hu', NULL, 'Győr'),
    ('Varga Krisztina', 'kriszta.varga@example.hu', '+36 30 999 0011', 'Budapest');

INSERT INTO dogs (name, is_girl, born_at, breed, weight_kg, color, adopted_at, owner_id) VALUES
    ('Bodri', 0, '2019-03-12', 'Puli', 13.5, 'fekete', '2019-06-01', 1),
    ('Cirmi', 1, '2021-07-04', 'Mudi', 8.2, 'fakó', '2021-09-15', 1),
    ('Luna', 1, '2018-11-20', 'Labrador', 28.4, 'krém', '2019-01-10', 2),
    ('Rex', 0, '2016-05-02', 'Német juhász', 34.0, 'barna', '2016-08-20', 2),
    ('Pötyi', 1, '2022-01-30', 'Tacskó', 6.1, 'vörös', '2022-04-01', 3),
    ('Morzsa', 0, '2015-09-14', 'Keverék', 18.7, 'tarka', '2015-12-24', 4),
    ('Bogyó', 1, '2020-06-06', 'Beagle', 12.3, 'tricolor', '2020-09-09', 4),
    ('Dundi', 0, '2017-02-18', 'Golden retriever', 31.2, 'arany', '2017-05-05', 5),
    ('Zsömle', 1, '2023-04-22', 'Francia bulldog', 11.8, 'szürke', NULL, 6),
    ('Keksz', 0, '2014-08-08', 'Keverék', 22.5, 'fekete', '2014-11-11', NULL),
    ('Pamacs', 1, '2021-12-01', 'Samoyed', 24.9, 'fehér', NULL, NULL),
    ('Villám', 0, '2019-10-10', 'Whippet', 10.4, 'csíkos', '2020-01-15', 6);
