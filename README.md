# 🦉 Garagem Coruja

[![CI](https://github.com/GabrielCoruja/garagem-central/actions/workflows/ci.yml/badge.svg)](https://github.com/GabrielCoruja/garagem-central/actions/workflows/ci.yml)
![RabbitMQ](https://img.shields.io/badge/RabbitMQ_4-FF6600?style=flat-square&logo=rabbitmq&logoColor=white)
![CloudEvents](https://img.shields.io/badge/CloudEvents_1.0-1A6BFF?style=flat-square)
![AsyncAPI](https://img.shields.io/badge/AsyncAPI_3-4F2CB3?style=flat-square&logo=asyncapi&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker_Compose-2496ED?style=flat-square&logo=docker&logoColor=white)

Quatro sistemas em torno de carros clássicos elétricos: uma locadora, uma oficina, uma loja de peças e uma agenda de encontros. Cada um tem o próprio repositório, o próprio servidor e o próprio banco. Nenhum chama o outro: eles conversam por mensagens no RabbitMQ, e a coruja mostra cada recado viajando.

**Abra a central: https://gabrielcoruja.github.io/garagem-central/**

A página roda sem instalar nada. Nela, os quatro back-ends e a fila são simulados no navegador, com as mesmas rotas e mensagens. Com o Docker, a mesma página acompanha o RabbitMQ de verdade.

![Central com a coruja no meio e quatro sistemas ligados a ela por tubos. A Oficina está desligada, com quatro recados esperando na fila](docs/tela.webp)

## Experimente em um minuto

1. Aperte **Vender uma peça** e siga a cápsula até a Oficina. A resposta volta pelo outro tubo.
2. Desligue a **Oficina** na chave e venda de novo. A Loja continua aceitando pedidos, e os recados se juntam no tubo. Ligue e veja a fila andar em ordem.
3. Mande um **Recado estragado**. A Oficina tenta três vezes, ele vai para a fila de erros e os outros recados passam na frente.
4. Abra [dois sistemas lado a lado](https://gabrielcoruja.github.io/garagem-central/lado-a-lado/) e compre uma peça na Loja. A gaveta da Oficina baixa na hora.

## Os quatro sistemas

| Sistema | O que faz | Servidor | Tela | Banco |
| :-- | :-- | :-- | :-- | :-- |
| 🚗 [Locadora](https://github.com/GabrielCoruja/garagem-locadora) | Aluga os carros e reserva para os encontros | Node.js, Express, TypeScript | React | MySQL |
| 🔧 [Oficina](https://github.com/GabrielCoruja/garagem-oficina) | Revisa os carros e cuida do estoque de peças | Java, Spring Boot, Spring Security | Angular | PostgreSQL |
| 🛒 [Loja](https://github.com/GabrielCoruja/garagem-loja) | Vende as peças | Java, Spring Boot | React, Redux | PostgreSQL |
| 🏁 [Encontros](https://github.com/GabrielCoruja/garagem-encontros) | Organiza a temporada e as inscrições | Java, Spring Boot | Angular | MySQL |

## As mensagens

```mermaid
flowchart LR
  encontros["🏁 Encontros"]
  locadora["🚗 Locadora"]
  oficina["🔧 Oficina"]
  loja["🛒 Loja"]
  encontros -- "inscrição nova ou cancelada" --> locadora
  locadora -- "carro reservado ou indisponível" --> encontros
  locadora -- "carro devolvido" --> oficina
  oficina -- "revisão aberta ou terminada" --> locadora
  loja -- "pedido novo ou cancelado" --> oficina
  oficina -- "peças separadas, falta de peça, estoque" --> loja
```

Todas passam pelo exchange `garage.events`, do tipo topic, no formato [CloudEvents](https://cloudevents.io/).

| Mensagem | De | Para |
| :-- | :-- | :-- |
| `order.created`, `order.cancelled` | Loja | Oficina |
| `stock.reserved`, `stock.rejected`, `stock.changed` | Oficina | Loja |
| `rental.finished` | Locadora | Oficina |
| `maintenance.opened`, `maintenance.finished` | Oficina | Locadora |
| `registration.created`, `registration.cancelled` | Encontros | Locadora |
| `car.reserved`, `car.unavailable` | Locadora | Encontros |
| `rental.started` | Locadora | ninguém por enquanto |

O contrato de cada uma está em [`contratos/eventos.schema.json`](contratos/eventos.schema.json), e a descrição completa em [`contratos/asyncapi.yaml`](contratos/asyncapi.yaml). Os testes dos quatro sistemas conferem as mensagens que eles publicam com esse contrato.

## Como nada se perde

- **Caixa de saída.** O sistema grava a mensagem no próprio banco, na mesma transação da mudança que a causou. Só depois ela vai para o RabbitMQ, que confirma o recebimento.
- **Uma fila para cada sistema.** Quem está desligado encontra os recados na volta, em ordem.
- **Caixa de entrada.** Quem recebe anota o número da mensagem na mesma transação do trabalho. Se ela chegar duas vezes, a segunda não faz nada.
- **Três tentativas.** Uma mensagem que falha espera cinco segundos em `<sistema>.retry` e volta para o fim da fila. Depois da terceira, vai para `<sistema>.dead`, de onde pode ser reenviada ou descartada.
- **Conversas com começo e fim.** Toda resposta leva o `correlationid` de quem a causou. É assim que a central junta os recados de uma mesma compra.

## Rodar tudo na sua máquina

Só precisa do Docker. Não é preciso clonar os outros repositórios.

```sh
git clone https://github.com/GabrielCoruja/garagem-central.git
cd garagem-central
docker compose up --build
```

A primeira vez monta os nove programas e leva alguns minutos.

| Sistema | Tela | API |
| :-- | :-- | :-- |
| Central | http://localhost:3000 | |
| Locadora | http://localhost:8081 | http://localhost:3001 |
| Oficina | http://localhost:8082 | http://localhost:3002 |
| Loja | http://localhost:8083 | http://localhost:3003 |
| Encontros | http://localhost:8084 | http://localhost:3004 |
| RabbitMQ | http://localhost:15672 (guest, guest) | |

Para ver a fila encher, desligue um sistema e trabalhe em outro:

```sh
docker compose stop oficina-api
docker compose start oficina-api
```

Se você clonou os cinco repositórios lado a lado e quer usar as suas mudanças:

```sh
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build
```

## Testes

```sh
npm ci
npm test                    # contratos, demonstração e diário da central
npm run test:ponta-a-ponta  # com a garagem no ar
```

O segundo comando usa os quatro sistemas, os dois bancos e o RabbitMQ de verdade. O GitHub Actions faz o mesmo a cada mudança e uma vez por semana. São nove cenas:

1. Os quatro sistemas sobem e a central enxerga todos.
2. A Loja vende, a Oficina separa a peça e a vitrine mostra o estoque novo.
3. Falta peça: o pedido é recusado e nada sai da gaveta.
4. Um carro devolvido passa da quilometragem, vai para a revisão e volta liberado.
5. Quem se inscreve em um encontro recebe um carro e, ao desistir, a reserva cai.
6. Com a Oficina desligada, a Loja vende. O pedido anda quando ela volta.
7. Com o RabbitMQ desligado, o pedido espera no banco da Loja e segue depois.
8. Um recado estragado falha três vezes e vai para a fila de erros, sem segurar os outros.
9. As telas abrem com o endereço da API de verdade.

## O que há neste repositório

```
contratos/       # o formato das mensagens
demo/            # os quatro back-ends e a fila, simulados no navegador
ui/              # a barra e o correio que aparecem nos quatro sistemas
painel/          # a tela da central
lado-a-lado/     # dois sistemas na mesma janela
servidor/        # acompanha o RabbitMQ e entrega o painel no Docker
docker/          # um banco e um usuário para cada sistema
pecas/           # os desenhos das peças
testes/
```

A central só escuta. Ela recebe uma cópia dos recados e nunca fica no caminho: se ela cair, os quatro sistemas continuam conversando.

## Licença

MIT. Veja [LICENSE](LICENSE).

Feito por [Gabriel Dalseco](https://www.linkedin.com/in/gabrieldalseco/).
