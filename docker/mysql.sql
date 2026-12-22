-- Um banco e um usuário para cada sistema. Um não enxerga o outro.
CREATE DATABASE rental_car_db;
CREATE USER 'locadora'@'%' IDENTIFIED BY 'locadora';
GRANT ALL ON rental_car_db.* TO 'locadora'@'%';

CREATE DATABASE meets;
CREATE USER 'encontros'@'%' IDENTIFIED BY 'encontros';
GRANT ALL ON meets.* TO 'encontros'@'%';
