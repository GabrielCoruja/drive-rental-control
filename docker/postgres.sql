-- Um banco e um usuário para cada sistema. Um não enxerga o outro.
CREATE USER oficina PASSWORD 'oficina';
CREATE DATABASE workshop OWNER oficina;
REVOKE CONNECT ON DATABASE workshop FROM PUBLIC;

CREATE USER loja PASSWORD 'loja';
CREATE DATABASE store OWNER loja;
REVOKE CONNECT ON DATABASE store FROM PUBLIC;
