// Rack suspenso da sala, peça por peça, em centímetros. O 3D e o documento do marceneiro (pasta ferramentas) saem daqui, então as medidas são sempre as mesmas.
// Peça: n nome, x da esquerda, y de baixo, z da parede para a frente, w largura, h altura, d fundo, m madeira (a clara, b escura), vaos rasgos para o ar e os fios [x, z, largura, fundo], furo passagem na divisória [y, z, altura, fundo].
const T = 1.8, W = 122, D = 36;
const p = (n, x, y, z, w, h, d, m, more) => ({ n, x, y, z, w, h, d, m, ...more });
// PS5 Slim Digital deitado: 35,8 x 21,6 x 8 cm, com pezinhos. Fica a 7 cm do fundo do móvel, para a fiação e a saída de ar.
export const PS5 = { w: 35.8, d: 21.6, h: 8, pe: .8, z: T + 7 };
const body = (x, vaos, more) => [p('Tampo', 0, 30, 0, W, 4, D, 'b', { vaos }), p('Base', 0, 0, 0, W, 4, D, 'b', { vaos }), p('Lateral', 118, 4, 0, 4, 26, D, 'b'), p('Fundo', 0, 4, 0, 118, 26, T, 'b'), p('Divisória', x, 4, T, T, 26, D - T, 'b', more)];
// giro: eixo da porta [y, z] e o ângulo em graus quando aberta.
// tomada: recorte do fundo, dentro do armário, para a tomada e o cabo da internet [x, y, largura, altura].
export const RACK = { w: W, d: D, h: 34, ps: [22.9, 4], giro: [4.3, 36, 90], tomada: [78.4, 5.5, 14, 10],
    pecas: [...body(51, [[7.9, 3, 30, 3.5], [70.4, 3, 30, 3.5]], { furo: [6, 3, 5, 6] }), p('Porta', 53.1, 4.3, D - T, 64.6, 25.4, T, 'a')] };
