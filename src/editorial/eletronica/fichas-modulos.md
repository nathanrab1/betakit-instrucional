<!--
Fichas dos módulos do gaveteiro da sala Eletrônica (página /fichas/).
Cada "## " abre a ficha de um módulo: o título é o id do módulo em src/bench/catalog.ts.
Dentro dela, cada "### " é uma seção da ficha. Parágrafos separados por linha em branco.
A seção "### Partes" não aparece como texto: cada linha "- lugar: Título — complemento" vira uma etiqueta
com seta no desenho. O "lugar" é um ponto do desenho definido em src/bench/moduleSpots.ts.
O nome, a família e o desenho do módulo vêm do catálogo; aqui fica só o texto.
Situação: rascunho, para revisão do autor.
-->

# Fichas dos módulos

Cada gaveta guarda um módulo do beta kit. Folheie as fichas para saber o que cada um faz, como ligar e uma ideia para a sala de aula. Em cada ficha, "testar na bancada" monta o módulo na bancada, pronto para experimentar.

## power

### Partes

- saida-p2: Saída P2 — o cabo sai daqui
- led-azul: LED azul — aceso quando ligado
- chave: Chave — liga e desliga tudo
- pilhas: Duas pilhas AA

### O que faz

É onde todo circuito começa. Leva duas pilhas AA e manda energia e sinal para o próximo módulo. A chave deslizante liga e desliga; o LED azul acende quando ele está ligado.

### Como ligar

Tem uma entrada P2, em cima. Ligue um cabo nela e leve até a entrada de baixo do primeiro módulo do circuito.

### Dica para o professor

Peça para a turma montar tudo com o Energia desligado e só ligar no fim. É o momento de conferir os cabos juntos antes de ver o resultado.

## push

### Partes

- saida-p2: Saída P2 — o sinal segue daqui
- led-amarelo: LED amarelo — o sinal está saindo
- botao: Botão — aperte e segure
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo do Energia entra aqui

### O que faz

Um botão. Passa o sinal só enquanto está apertado: soltou, desliga.

### Como ligar

O cabo que vem do Energia entra pela P2 de baixo; a P2 de cima manda o sinal adiante, para uma saída ou outra entrada. O LED azul mostra que chegou energia; o amarelo, que o sinal está saindo.

### Dica para o professor

A campainha de casa funciona assim. Compare com o Switch para falar de botão que "volta" e chave que "fica".

## switch

### Partes

- saida-p2: Saída P2 — o sinal segue daqui
- led-amarelo: LED amarelo — o sinal está saindo
- chave: Chave — deslize para ligar
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo do Energia entra aqui

### O que faz

Uma chave deslizante: liga ou desliga e fica na posição em que foi deixada.

### Como ligar

O cabo que vem do Energia entra pela P2 de baixo; a P2 de cima manda o sinal adiante. LED azul: chegou energia. LED amarelo: o sinal está saindo.

### Dica para o professor

É o interruptor de luz. Ponha um Switch e um Push em fila: a saída só funciona com a chave ligada e o botão apertado, as duas condições juntas.

## inclinacao

### Partes

- saida-p2: Saída P2 — o sinal segue daqui
- led-amarelo: LED amarelo — o sinal está saindo
- sensor: Sensor de inclinação — vire o módulo
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo do Energia entra aqui

### O que faz

Um sensor de inclinação: dentro dele, uma bolinha rola quando o módulo é virado e fecha o contato. Passa o sinal enquanto o módulo está inclinado; endireitou, desliga. Na bancada, toque no módulo para virar e toque de novo para desvirar.

### Como ligar

O cabo que vem do Energia entra pela P2 de baixo; a P2 de cima manda o sinal adiante. LED azul: chegou energia. LED amarelo: o sinal está saindo.

### Dica para o professor

Prenda o módulo numa porta de papelão, numa gangorra ou num boneco que tomba, e ligue um LED ou o Buzzer para "avisar" quando ele vira.

## contato

### Partes

- saida-p2: Saída P2 — o sinal segue daqui
- led-amarelo: LED amarelo — o sinal está saindo
- pads: Pads de contato — toque os dois
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo do Energia entra aqui

### O que faz

Dois pads de contato: passa o sinal enquanto um dedo toca os dois ao mesmo tempo. Na bancada, segure o clique sobre os pads.

### Como ligar

O cabo que vem do Energia entra pela P2 de baixo; a P2 de cima manda o sinal adiante. LED azul: chegou energia. LED amarelo: o sinal está saindo.

### Dica para o professor

Um bom começo para falar de condutores: o que mais, além do dedo, fecha os dois pads?

## potenciometro

### Partes

- saida-p2: Saída P2 — o sinal segue daqui
- led-amarelo: LED amarelo — o sinal está saindo
- giro: Botão giratório — gire para regular
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo do Energia entra aqui

### O que faz

Um botão giratório que regula a intensidade do sinal, de nada até o máximo. A saída responde na mesma medida: brilho, velocidade ou volume.

### Como ligar

O cabo que vem do Energia entra pela P2 de baixo; a P2 de cima manda o sinal adiante. LED azul: chegou energia. LED amarelo: o sinal está saindo.

### Dica para o professor

Mostra que um sinal não precisa ser só liga e desliga. Peça para a turma girar devagar e descrever o que muda na saída.

## ldr

### Partes

- saida-p2: Saída P2 — o sinal segue daqui
- led-amarelo: LED amarelo — o sinal está saindo
- sensor: Sensor de luz — no escuro, mais sinal
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo do Energia entra aqui

### O que faz

Um sensor de luz. Quanto mais escuro, mais forte o sinal, como uma luz noturna. Na bancada, um controle deslizante faz o papel da luz do ambiente.

### Como ligar

O cabo que vem do Energia entra pela P2 de baixo; a P2 de cima manda o sinal adiante. LED azul: chegou energia. LED amarelo: o sinal está saindo.

### Dica para o professor

Com a placa de verdade, peça para cobrirem o sensor com a mão e observarem a saída. Onde uma luz que acende sozinha no escuro seria útil?

## led-branco

### Partes

- led: LED — acende com o sinal
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo entra aqui

### O que faz

Um LED branco de 10 mm que acende quando chega sinal. O brilho acompanha a força do sinal.

### Como ligar

Tem uma P2, embaixo. Ela recebe o cabo do Energia ou da P2 de cima de uma entrada. O LED azul pequeno mostra que chegou energia.

### Dica para o professor

Dentro de uma caixa de papelão com uma janela de papel vegetal, vira uma luminária.

## led-vermelho

### Partes

- led: LED — acende com o sinal
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo entra aqui

### O que faz

Um LED vermelho de 10 mm que acende quando chega sinal. O brilho acompanha a força do sinal.

### Como ligar

Tem uma P2, embaixo. Ela recebe o cabo do Energia ou da P2 de cima de uma entrada. O LED azul pequeno mostra que chegou energia.

### Dica para o professor

Vermelho costuma dizer "atenção". Com o Push, vira um sinal de alerta que a turma pode usar num jogo.

## led-verde

### Partes

- led: LED — acende com o sinal
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo entra aqui

### O que faz

Um LED verde de 10 mm que acende quando chega sinal. O brilho acompanha a força do sinal.

### Como ligar

Tem uma P2, embaixo. Ela recebe o cabo do Energia ou da P2 de cima de uma entrada. O LED azul pequeno mostra que chegou energia.

### Dica para o professor

Junto com o vermelho e o amarelo, dá para montar um semáforo de papelão. Quem acende cada luz?

## led-azul

### Partes

- led: LED — acende com o sinal
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo entra aqui

### O que faz

Um LED azul de 10 mm que acende quando chega sinal. O brilho acompanha a força do sinal.

### Como ligar

Tem uma P2, embaixo. Ela recebe o cabo do Energia ou da P2 de cima de uma entrada. O LED azul pequeno mostra que chegou energia.

### Dica para o professor

Com o LDR antes dele, vira uma luz noturna que acende sozinha.

## led-amarelo

### Partes

- led: LED — acende com o sinal
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo entra aqui

### O que faz

Um LED amarelo de 10 mm que acende quando chega sinal. O brilho acompanha a força do sinal.

### Como ligar

Tem uma P2, embaixo. Ela recebe o cabo do Energia ou da P2 de cima de uma entrada. O LED azul pequeno mostra que chegou energia.

### Dica para o professor

Com o Potenciômetro antes dele, vira uma luz regulável, como a de um abajur.

## buzzer

### Partes

- buzzer: Buzzer — apita com o sinal
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo entra aqui

### O que faz

Apita quando chega sinal. Com o sinal mais fraco, apita mais baixo.

### Como ligar

Tem uma P2, embaixo. Ela recebe o cabo do Energia ou da P2 de cima de uma entrada. O LED azul pequeno mostra que chegou energia.

### Dica para o professor

Com o Push, vira uma campainha; com o Sensor Contato, um jogo de "não pode encostar".

## motor-dc

### Partes

- eixo: Eixo — gira com o sinal
- trava: Botão de trava — inverte o sentido
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo entra aqui

### O que faz

Um motor de redução: gira o eixo, mais rápido quanto mais forte o sinal. O botão de trava inverte o sentido.

### Como ligar

Tem uma P2, embaixo. Ela recebe o cabo do Energia ou da P2 de cima de uma entrada. O LED azul pequeno mostra que chegou energia.

### Dica para o professor

Encaixe no eixo uma roda, uma hélice ou um disco de papelão desenhado e veja o que acontece quando ele gira.

## motor-vibracao

### Partes

- motor: Motor — treme com o sinal
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo entra aqui

### O que faz

Um motor que treme quando chega sinal, mais forte quanto mais forte o sinal.

### Como ligar

Tem uma P2, embaixo. Ela recebe o cabo do Energia ou da P2 de cima de uma entrada. O LED azul pequeno mostra que chegou energia.

### Dica para o professor

Preso numa base leve de papelão, faz um pequeno robô "andar" de tanto vibrar.

## fio-de-fada

### Partes

- cordao: Cordão de luzinhas — brilha com o sinal
- pads: Pads + e − — prendem o cordão
- led-azul: LED azul — chegou energia
- entrada-p2: Entrada P2 — o cabo entra aqui

### O que faz

Um cordão de luzinhas preso nos pads + e − do módulo. O brilho acompanha a força do sinal.

### Como ligar

Tem uma P2, embaixo. Ela recebe o cabo do Energia ou da P2 de cima de uma entrada. O LED azul pequeno mostra que chegou energia.

### Dica para o professor

Bom para iluminar maquetes e cenários de papelão: o cordão contorna janelas, árvores e letreiros.

## benjamim

### Partes

- saidas: Duas P2 — um cabo em cada
- plugue: Plugue — encaixa numa P2

### O que faz

Um adaptador: um plugue embaixo e duas P2 em cima. Leva energia e sinal para dois lados ao mesmo tempo. Se juntar dois sinais, vale o mais forte.

### Como ligar

Encaixe o plugue direto na P2 de um módulo e ligue um cabo em cada uma das duas P2 de cima.

### Dica para o professor

Duas saídas reagindo juntas, como uma luz e um som, ou dois botões diferentes acendendo a mesma luz.
