# Catálogo de módulos — bancada de eletrônica

| | |
|---|---|
| Data | 2026-12-04 |
| Situação | Rascunho com as decisões de 2026-12-04 |
| Fonte | `beta_kit_unplugged_all.zip` (KiCad 10), com 15 módulos. O Motor de Vibração foi descrito pelo autor. |

Este documento diz como cada módulo do beta kit se comporta no simulador. Ele vem antes dos desenhos e do código. Quando for aprovado, vira a regra da simulação.

## 1. Regras gerais

### O cabo P2

Cada cabo P2 macho-macho liga uma entrada P2 a outra e leva três vias:

| Via do P2 | O que leva |
|---|---|
| Corpo (capa) | Terra (−) |
| Anel | Energia (VCC) |
| Ponta | Sinal |

O participante puxa o cabo de uma entrada P2 até outra. Cada entrada P2 aceita um cabo só. Para ligar dois cabos no mesmo lugar, ele usa o **benjamim**.

### O sinal tem intensidade

O sinal vai de **0 a 100%**:
- **0%**: desligado.
- **100%**: ligado direto, por exemplo um botão apertado.
- **Entre 0% e 100%**: vem do Potenciômetro e do LDR. Na placa de verdade isso é um sinal pulsado (PWM).

### Como o sinal anda

1. O **Energia** ligado manda energia e sinal a 100%.
2. Um **módulo de entrada** recebe energia e sinal pela entrada P2 de baixo e manda os dois adiante pela de cima. A energia passa sempre. O sinal só passa se a condição do módulo estiver valendo, e na intensidade do módulo.
3. **Entradas em fila funcionam como "E"**: o sinal que chega ao fim é o menor da fila. Por exemplo, Potenciômetro a 60% seguido de Push apertado dá 60%. O mesmo Potenciômetro com o Push solto dá 0%.
4. Um **módulo de saída** recebe energia e sinal e mostra o resultado na intensidade que chegou: brilho, velocidade, vibração ou volume.
5. O **benjamim** divide as três vias: as duas pontas recebem a mesma coisa. Se ele for usado para juntar dois sinais, vale o maior ("OU").

### LEDs de status

Todos os módulos, menos o Energia, têm os dois LEDs pequenos:

| LED | Acende quando |
|---|---|
| Azul | Chega energia no módulo |
| Amarelo (só nas entradas) | O sinal está saindo do módulo |

O Energia tem só o LED azul, que acende quando ele está ligado.

## 2. Módulos

As medidas vêm da placa. Cada módulo é uma bolacha de cerca de 50 × 38 mm com encaixes laterais. O Energia é mais alto e mais estreito: leva duas pilhas AA.

### Energia

| # | Módulo | Entradas P2 | O participante mexe em | O que se vê | Regra |
|---|---|---|---|---|---|
| 1 | **Energia** | 1, em cima (saída) | Chave deslizante liga/desliga | LED azul | Ligado: manda energia e sinal a 100%. Desligado: não manda nada. Leva duas pilhas AA. |

### Entradas

As entradas têm duas entradas P2: **a de baixo recebe**, **a de cima manda adiante**.

| # | Módulo | O participante mexe em | Tipo de sinal | Regra |
|---|---|---|---|---|
| 2 | **Push** | Botão de 12 mm | Liga/desliga | Passa o sinal **enquanto o botão está apertado**. |
| 3 | **Switch** | Chave deslizante | Liga/desliga | Passa o sinal enquanto a chave está ligada. Ela fica na posição em que foi deixada. |
| 4 | **Sensor de Inclinação** | Toque para virar | Liga/desliga | Passa o sinal **enquanto o módulo está virado**. Um toque vira, outro desvira; o sensor aparece inclinado. |
| 5 | **Sensor Contato** | Os dois pads de contato | Liga/desliga | Passa o sinal **enquanto o participante segura o clique ou o dedo nos pads**. |
| 6 | **Potenciômetro** | Botão giratório | **Intensidade** | Passa o sinal na intensidade do giro, de 0 a 100%. |
| 7 | **LDR** | Controle deslizante de luz (escuro ↔ claro) | **Intensidade** | Passa o sinal conforme a luz: quanto mais escuro, mais forte (decisões B e C). |

### Saídas

As saídas têm **uma entrada P2, embaixo**. Com energia, o LED azul acende. A carga só funciona quando chega sinal.

| # | Módulo | O que se vê/ouve | Intensidade muda | Extra |
|---|---|---|---|---|
| 8 | **LED Branco** | LED de 10 mm acende | Brilho | — |
| 9 | **LED Vermelho** | LED de 10 mm acende | Brilho | — |
| 10 | **LED Verde** | LED de 10 mm acende | Brilho | — |
| 11 | **LED Azul** | LED de 10 mm acende | Brilho | — |
| 12 | **LED Amarelo** | LED de 10 mm acende | Brilho | — |
| 13 | **Buzzer** | Apita (som no navegador) | Volume | — |
| 14 | **Motor DC** | Motor de redução em pé, eixo girando | Velocidade | Botão de trava que **inverte o sentido** |
| 15 | **Motor de Vibração** | O módulo treme | Força da vibração | Sem chave |
| 16 | **Fio de Fada** | Cordão de luzinhas preso nos pads + e − | Brilho | O cordão aparece desenhado junto com o módulo |

### Acessórios

| Peça | Regra |
|---|---|
| **Benjamim** | Encaixa numa entrada P2 de um módulo e abre duas entradas P2 para dois cabos. Leva as três vias para os dois lados. |

## 3. Exemplos para conferir

| Circuito | Resultado esperado |
|---|---|
| Energia → LED Vermelho | LED aceso a 100% |
| Energia desligado → LED Vermelho | Tudo apagado, nem o azul acende |
| Energia → Push → Buzzer | Apita enquanto o botão está apertado |
| Energia → Potenciômetro → Motor DC | Velocidade segue o giro; o botão de trava inverte o sentido |
| Energia → Switch → Push → LED Verde | Só acende com a chave ligada **e** o botão apertado |
| Energia → LDR → benjamim → LED Azul + Buzzer | Os dois reagem juntos à luz |
| Energia → benjamim → (Push e Sensor de Inclinação) → benjamim → LED | Acende com o botão **ou** com o módulo virado |

## 4. Decisões

- **A. Sensor de Inclinação** (antes Shake): um toque vira o módulo, e ele passa o sinal enquanto está virado; outro toque desvira. O sensor aparece inclinado, com a bolinha encostada nos contatos.
- **B. LDR**: quanto mais escuro, mais forte o sinal, como uma luz noturna. Confirmado na placa.
- **C. Ajuste do LDR**: o trimpot RV2 não aparece no simulador.
- **D. Buzzer**: com o sinal fraco, ele apita **mais baixo**. O volume segue a intensidade.
- **E. Cabo ao contrário**: se o cabo entrar pela entrada P2 de cima de **qualquer** módulo de entrada, o módulo não funciona e o simulador mostra uma dica para inverter o cabo. Isso vale até para Push, Switch e Sensor de Inclinação, que na placa de verdade funcionariam.
- **F. Energia ligado em outro Energia**: o cabo encaixa, mas não acontece nada.
