// ============================================================
// DATOS DEL MAPA (plataformas y puntos de reaparición)
//
// Modo 1J: Arena abierta actual con 3 niveles + techo. Las
// plataformas tienen un tamaño mediano (200-380px) y están
// repartidas uniformemente por todo el ancho del mapa (x=30 a
// x=1890). Cada plataforma superior está desplazada lateralmente
// respecto a su soporte, dejando un voladizo (zona franca de
// salto) de 90-220px para subir en diagonal sin chocar jamás con
// la parte inferior de la plataforma superior. Saltos de 100-110px
// (máx. del juego ~163px) y espacio libre de 80px bajo cada
// plataforma (> altura del jugador, 60px).
//
// Modo 2J: Torres Gemelas y el Pozo — dos rascacielos simétricos
// de 3 plantas en los bordes frente a un abismo vertical central
// con cajas de cobertura, peldaños de grúa y una góndola elevada.
// ============================================================
import { MAPA_ANCHO, MAPA_ALTO } from './constants.js?v=8.0';
import { Plataforma } from './objects/Platform.js?v=8.0';

function crearPlataformas1J() {
    return [
        // Suelo principal
        new Plataforma({ x: 0, y: MAPA_ALTO - 50, ancho: MAPA_ANCHO, alto: 50 }),

        // ===== Nivel 1 (tope 640) — accesible desde el suelo (Δy 110) =====
        new Plataforma({ x: 30, y: 640, ancho: 370, alto: 20 }),   // P1 izquierda [30-400]
        new Plataforma({ x: 760, y: 640, ancho: 380, alto: 20 }),  // P1 central [760-1140]
        new Plataforma({ x: 1520, y: 640, ancho: 370, alto: 20 }), // P1 derecha [1520-1890]

        // ===== Nivel 2 (tope 540) — accesible desde el nivel 1 (Δy 100) =====
        new Plataforma({ x: 180, y: 540, ancho: 340, alto: 20 }),  // P2 izquierda [180-520]
        new Plataforma({ x: 850, y: 540, ancho: 220, alto: 20 }),  // P2 central [850-1070]
        new Plataforma({ x: 1400, y: 540, ancho: 340, alto: 20 }), // P2 derecha [1400-1740]

        // ===== Nivel 3 (tope 440) — accesible desde el nivel 2 (Δy 100) =====
        new Plataforma({ x: 60, y: 440, ancho: 240, alto: 20 }),   // P3 izquierda [60-300]
        new Plataforma({ x: 680, y: 440, ancho: 260, alto: 20 }),  // P3 central [680-940]
        new Plataforma({ x: 1620, y: 440, ancho: 240, alto: 20 }), // P3 derecha [1620-1860]

        // ===== Techo (tope 340) — accesible desde el nivel 3 (Δy 100) =====
        new Plataforma({ x: 830, y: 340, ancho: 260, alto: 20 }),  // TECHO [830-1090]
    ];
}

function crearPlataformas2J() {
    return [
        // Calle / fondo del pozo urbano
        new Plataforma({ x: 0, y: MAPA_ALTO - 50, ancho: MAPA_ANCHO, alto: 50 }),

        // Rascacielos Oeste (3 plantas con escalera interna, ventana y cornisa)
        new Plataforma({ x: 0, y: 595, ancho: 450, alto: 20 }),    // TO-P1 [0-450]
        new Plataforma({ x: 500, y: 650, ancho: 110, alto: 20 }),  // TO-Esc1 [500-610]
        new Plataforma({ x: 140, y: 440, ancho: 500, alto: 20 }),  // TO-P2 [140-640]
        new Plataforma({ x: 590, y: 395, ancho: 50, alto: 45 }),   // TO-Muro2 [590-640]
        new Plataforma({ x: 270, y: 290, ancho: 370, alto: 24 }),  // TO-P3 [270-640]
        new Plataforma({ x: 590, y: 160, ancho: 50, alto: 130 }),  // TO-Cor [590-640]

        // Rascacielos Este (espejo arquitectónico)
        new Plataforma({ x: 1470, y: 595, ancho: 450, alto: 20 }), // TE-P1 [1470-1920]
        new Plataforma({ x: 1310, y: 650, ancho: 110, alto: 20 }), // TE-Esc1 [1310-1420]
        new Plataforma({ x: 1280, y: 440, ancho: 500, alto: 20 }), // TE-P2 [1280-1780]
        new Plataforma({ x: 1280, y: 395, ancho: 50, alto: 45 }),  // TE-Muro2 [1280-1330]
        new Plataforma({ x: 1280, y: 290, ancho: 370, alto: 24 }), // TE-P3 [1280-1650]
        new Plataforma({ x: 1280, y: 160, ancho: 50, alto: 130 }), // TE-Cor [1280-1330]

        // Pozo central (cajas, peldaños de grúa y una única góndola suspendida)
        new Plataforma({ x: 770, y: 685, ancho: 85, alto: 65 }),   // Caja-PO [770-855]
        new Plataforma({ x: 1065, y: 685, ancho: 85, alto: 65 }),  // Caja-PE [1065-1150]
        new Plataforma({ x: 720, y: 545, ancho: 110, alto: 20 }),  // Grúa-O [720-830]
        new Plataforma({ x: 1090, y: 545, ancho: 110, alto: 20 }), // Grúa-E [1090-1200]
        new Plataforma({ x: 850, y: 415, ancho: 220, alto: 26 }),  // Góndola [850-1070]
    ];
}

export function crearPlataformas(modo = '1j') {
    return modo === '2j' ? crearPlataformas2J() : crearPlataformas1J();
}

// Puntos de reaparición arena principal (1J, Equipos y Todos contra todos):
// sobre superficies válidas y en zonas sin plataforma encima (altura de entidad = 60px).
export const puntosDeReaparicion = [
    { x: 100, y: 580 },   // P1 izquierda (zona sin techo encima)
    { x: 790, y: 580 },   // P1 central (fuera del solape con P2)
    { x: 1800, y: 580 },  // P1 derecha (zona sin techo encima)
    { x: 420, y: 480 },   // P2 izquierda (zona sin techo encima)
    { x: 1000, y: 480 },  // P2 central (fuera del solape con P3)
    { x: 1500, y: 480 },  // P2 derecha (zona sin techo encima)
    { x: 150, y: 380 },   // P3 izquierda (zona sin techo encima)
    { x: 750, y: 380 },   // P3 central (fuera del solape con TECHO)
    { x: 1710, y: 380 },  // P3 derecha (zona sin techo encima)
    { x: 950, y: 280 },   // TECHO central
    { x: 560, y: 690 },   // Suelo izquierdo-centro (cielo abierto)
    { x: 1320, y: 690 },  // Suelo derecho-centro (cielo abierto)
];

// Posiciones iniciales simétricas para modos por equipos (hasta 4v4)
const spawnsInicialesEquipoAzul = [
    { x: 140, y: 580 },   // P1 izquierda
    { x: 320, y: 480 },   // P2 izquierda
    { x: 150, y: 380 },   // P3 izquierda
    { x: 560, y: 690 },   // Suelo izquierda-centro
];

const spawnsInicialesEquipoRojo = [
    { x: 1740, y: 580 },  // P1 derecha
    { x: 1560, y: 480 },  // P2 derecha
    { x: 1710, y: 380 },  // P3 derecha
    { x: 1320, y: 690 },  // Suelo derecha-centro
];

// Posiciones iniciales distribuidas para Todos contra todos (3 a 8 combatientes)
const spawnsInicialesFFA = [
    { x: 140, y: 580 },   // P1: P1 izquierda
    { x: 1740, y: 580 },  // BOT 1: P1 derecha
    { x: 950, y: 280 },   // BOT 2: TECHO central
    { x: 560, y: 690 },   // BOT 3: Suelo izquierda-centro
    { x: 1320, y: 690 },  // BOT 4: Suelo derecha-centro
    { x: 150, y: 380 },   // BOT 5: P3 izquierda
    { x: 1710, y: 380 },  // BOT 6: P3 derecha
    { x: 1000, y: 480 },  // BOT 7: P2 central
];

export function obtenerSpawnsInicialesEquipos(tamEquipo) {
    return {
        azul: spawnsInicialesEquipoAzul.slice(0, tamEquipo),
        rojo: spawnsInicialesEquipoRojo.slice(0, tamEquipo)
    };
}

export function obtenerSpawnsInicialesFFA(total) {
    return spawnsInicialesFFA.slice(0, total);
}

// Puntos de reaparición modo 2J (Torres Gemelas y el Pozo).
export const puntosDeReaparicion2J = [
    { x: 455, y: 690 },   // Salida planta baja oeste
    { x: 1425, y: 690 },  // Salida planta baja este
    { x: 690, y: 690 },   // Fondo del pozo oeste
    { x: 1190, y: 690 },  // Fondo del pozo este
    { x: 940, y: 690 },   // Centro del pozo
    { x: 240, y: 535 },   // Torre oeste P1
    { x: 1640, y: 535 },  // Torre este P1
    { x: 195, y: 380 },   // Torre oeste P2 (hueco abierto)
    { x: 1685, y: 380 },  // Torre este P2 (hueco abierto)
    { x: 420, y: 230 },   // Ático oeste
    { x: 1460, y: 230 },  // Ático este
    { x: 940, y: 355 },   // Góndola suspendida
];

export function obtenerPuntosDeReaparicion(modo = '1j') {
    return modo === '2j' ? puntosDeReaparicion2J : puntosDeReaparicion;
}