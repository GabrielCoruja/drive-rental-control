#!/bin/sh
# Escreve os endereços usados pela tela. O mesmo pacote serve para qualquer ambiente.
# GARAGEM_CONFIG é um JSON: {"api":"http://localhost:3001","central":"http://localhost:3000/"}
echo "window.GARAGEM = ${GARAGEM_CONFIG:-{\}};" > /usr/share/nginx/html/config.js
