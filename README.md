# 🚗 Locadora da Garagem Coruja

[![CI](https://github.com/GabrielCoruja/drive-rental-control/actions/workflows/ci.yml/badge.svg)](https://github.com/GabrielCoruja/drive-rental-control/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express_5-000000?style=flat-square&logo=express&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![MySQL](https://img.shields.io/badge/MySQL_8.4-4479A1?style=flat-square&logo=mysql&logoColor=white)
![RabbitMQ](https://img.shields.io/badge/RabbitMQ_4-FF6600?style=flat-square&logo=rabbitmq&logoColor=white)

Dez clássicos brasileiros convertidos para elétricos, um pátio visto de cima e uma API em Node.js que sabe quem está com qual carro.

A Locadora é um dos quatro sistemas da [Garagem Coruja](https://github.com/GabrielCoruja/GabrielCoruja.github.io/tree/main/garagem-central). Cada um tem o próprio servidor e o próprio banco, e eles só conversam por mensagens no RabbitMQ.

**Abra a demonstração: https://gabrielcoruja.github.io/garagem-locadora/**

Ela roda sem instalar nada, com os quatro back-ends simulados no navegador.

**Quer tentar quebrar?** O [desafio](https://gabrielcoruja.github.io/garagem-locadora/?desafio) é este: saia com dois carros no mesmo nome.

![Pátio da Locadora visto de cima, com um carro escolhido e a ficha dele ao lado](docs/tela.webp)

## O que ela faz

- **Aluguel:** um carro por motorista e um motorista por carro. Carro em revisão ou reservado para o dia não sai do pátio.
- **Devolução:** soma os quilômetros rodados e avisa a Oficina.
- **Revisão:** quando a Oficina abre uma revisão, o carro sai da frota sozinho. Volta quando ela termina.
- **Reserva para encontros:** quem se inscreve em um encontro pode pedir um carro. A Locadora separa um que esteja livre na data, do tipo pedido, ou avisa que não há.
- **Cadastros:** carros e motoristas, com busca por cor, marca e nome.

## Como ela conversa com os outros

| Mensagem | Direção | O que acontece |
| :-- | :-- | :-- |
| `rental.started` | sai | Um motorista pegou a chave |
| `rental.finished` | sai para a Oficina | O carro voltou, com a quilometragem nova |
| `car.reserved`, `car.unavailable` | saem para os Encontros | Há carro para o inscrito, ou não |
| `maintenance.opened`, `maintenance.finished` | chegam da Oficina | O carro sai da frota, ou volta |
| `registration.created`, `registration.cancelled` | chegam dos Encontros | Separar um carro, ou soltar a reserva |

- **Caixa de saída:** a mensagem é gravada no banco na mesma transação da mudança e só depois vai para o RabbitMQ. Se ele cair, a Locadora continua atendendo.
- **Caixa de entrada:** o número de cada mensagem lida fica anotado, então a segunda cópia não faz nada.
- **Fila de erros:** três tentativas, com 5 segundos entre elas. Depois a mensagem vai para `rental.dead` e as outras seguem.

O formato das mensagens é o [CloudEvents](https://cloudevents.io/), e os testes conferem cada uma com o contrato que fica na central.

## Rodar na sua máquina

Com Docker:

```sh
git clone https://github.com/GabrielCoruja/drive-rental-control.git
cd drive-rental-control
docker compose up --build
```

| Endereço | O que é |
| :-- | :-- |
| http://localhost:8081 | Tela |
| http://localhost:3001 | API |
| http://localhost:15672 | Painel do RabbitMQ (guest, guest) |

Para ver os quatro sistemas conversando, use a [central](https://github.com/GabrielCoruja/GabrielCoruja.github.io/tree/main/garagem-central), que sobe todos juntos.

<details>
  <summary>Sem Docker, com SQLite</summary>

Com Node.js 22 ou mais novo. O RabbitMQ é opcional: sem ele, as mensagens esperam no banco.

```sh
cd backend
npm install
npm run db:local   # cria e preenche o banco
npm run dev        # http://localhost:3001
```

```sh
cd frontend
npm install
npm run dev        # http://localhost:5173, em demonstração
```

Para a tela usar a API, coloque o endereço dela em `frontend/public/config.js`.

</details>

## API

| Método | Rota | O que faz |
| :-- | :-- | :-- |
| `GET` | `/cars?color=red&brand=Ford` | Lista os carros, com situação, aluguel e reservas |
| `GET` `POST` `PUT` `DELETE` | `/cars/:id` | Consulta e cadastro de carros (a placa é o identificador) |
| `GET` `POST` `PUT` `DELETE` | `/drivers/:id` | Consulta e cadastro de motoristas |
| `GET` | `/rentals` | Últimos aluguéis |
| `POST` | `/rentals` | Entrega a chave: `{ licensePlateId, driverId, description }` |
| `PUT` | `/rentals/:driverId` | Devolve o carro: `{ distanceKm }` |
| `GET` | `/reservations` | Carros separados para os encontros |
| `GET` | `/stream` | Avisa a tela quando algo muda (SSE) |
| `GET` | `/health` | Situação da API e da ligação com o RabbitMQ |

O arquivo [`backend/Insomnia.json`](backend/Insomnia.json) traz todas as rotas prontas para testar.

## Por dentro

```
backend/src/
├── application/       # Express, rotas e tratamento de erros
├── domain/            # entidades, casos de uso, eventos e contratos dos repositórios
├── infraestructure/   # controllers, Sequelize, RabbitMQ e aviso para a tela
└── tests/             # integração com Jest e Supertest
frontend/src/
├── yard/              # o pátio em SVG: vagas, portão e carros vistos de cima
├── components/        # ficha do carro e raio X
└── lib/               # chamadas da API, cálculo da revisão e textos
```

- **O domínio não conhece Express, Sequelize nem RabbitMQ.** Os casos de uso falam com repositórios e com o correio por interfaces, e as factories montam as peças.
- **Dois pedidos ao mesmo tempo não levam o mesmo carro.** As linhas do carro e do motorista ficam travadas no banco até a transação terminar.
- **A tela é SVG desenhado em código**, sem imagens: cada carro muda de cor, de vaga e de situação a partir dos dados.

## Testes

```sh
cd backend && npm test
cd frontend && npm test
```

A cada push, o GitHub Actions roda os testes dos dois lados e liga a API com MySQL e RabbitMQ de verdade. A prova entrega uma chave, abre uma revisão e confere se uma mensagem estragada termina na fila de erros.

## História

O projeto nasceu como Drive Rental Control, uma API de carros, motoristas e aluguéis. Esta versão ganhou a tela, a mensageria e a ligação com os outros três sistemas.

## Licença

MIT. Veja [LICENSE](LICENSE).

Feito por [Gabriel Dalseco](https://www.linkedin.com/in/gabrieldalseco/).
