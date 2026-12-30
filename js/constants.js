// ============================================================
// CONSTANTES DEL JUEGO
// ============================================================

export const MAPA_ANCHO = 1920;
export const MAPA_ALTO = 800;
export const MARGEN_BORDE_CAMARA = 12;

export const GRAVEDAD = 0.6;
export const VEL_SALTO = -14;
export const VEL_CAIDA_MAX = 18;
export const ACELERACION = 1;
export const FRICCION_SUELO = 0.85;
export const FRICCION_AIRE = 0.95;
export const LN_FRICCION_SUELO = Math.log(FRICCION_SUELO);
export const LN_FRICCION_AIRE = Math.log(FRICCION_AIRE);
export const LN_SUAVIZADO_ANIM = Math.log(0.75);
export const VEL_PROYECTIL = 15;
export const RADIO_PROYECTIL = 5;
export const MAX_PARTICULAS = 160;
export const VEL_ROTACION = 0.05;
export const RADIO_APUNTADO = 60;
export const LIMITE_BAJAS = 5;

export const CAMARA_LENTA_ESCALA_MIN = 0.18;
export const CAMARA_LENTA_ESCALA_FINAL = 0.25;
export const CAMARA_LENTA_RETARDO_GAMEOVER = 75;

export const COLORES_EQUIPO_AZUL = ['#3498db', '#2e86de', '#54a0ff', '#1b76c6'];
export const COLORES_EQUIPO_ROJO = ['#e74c3c', '#c0392b', '#ff5252', '#d63031'];
export const COLORES_FFA = [
    '#3498db', // P1 - Azul
    '#e74c3c', // BOT 1 - Rojo
    '#2ecc71', // BOT 2 - Verde
    '#f39c12', // BOT 3 - Naranja
    '#9b59b6', // BOT 4 - Púrpura
    '#1abc9c', // BOT 5 - Turquesa
    '#f1c40f', // BOT 6 - Amarillo
    '#e84393'  // BOT 7 - Magenta
];

export const MODOS_JUEGO = {
    '1j': {
        id: '1j',
        tipo: 'duelo',
        etiqueta: '1 Jugador',
        total: 2,
        tamEquipo: 1,
        esLocal2J: false,
        limiteBajas: LIMITE_BAJAS,
        descripcion: `Meta: ${LIMITE_BAJAS} bajas`
    },
    '2j': {
        id: '2j',
        tipo: 'local2j',
        etiqueta: '2 Jugadores',
        total: 2,
        tamEquipo: 1,
        esLocal2J: true,
        limiteBajas: LIMITE_BAJAS,
        descripcion: `Meta: ${LIMITE_BAJAS} bajas`
    },
    '2v2': {
        id: '2v2',
        tipo: 'equipos',
        etiqueta: '2 VS 2',
        total: 4,
        tamEquipo: 2,
        esLocal2J: false,
        limiteBajas: 10,
        descripcion: 'Meta: 10 bajas'
    },
    '3v3': {
        id: '3v3',
        tipo: 'equipos',
        etiqueta: '3 VS 3',
        total: 6,
        tamEquipo: 3,
        esLocal2J: false,
        limiteBajas: 15,
        descripcion: 'Meta: 15 bajas'
    },
    '4v4': {
        id: '4v4',
        tipo: 'equipos',
        etiqueta: '4 VS 4',
        total: 8,
        tamEquipo: 4,
        esLocal2J: false,
        limiteBajas: 20,
        descripcion: 'Meta: 20 bajas'
    },
    ffa3: {
        id: 'ffa3',
        tipo: 'ffa',
        etiqueta: 'Todos contra todos 3',
        total: 3,
        tamEquipo: 1,
        esLocal2J: false,
        limiteBajas: 10,
        descripcion: 'Meta: 10 bajas'
    },
    ffa4: {
        id: 'ffa4',
        tipo: 'ffa',
        etiqueta: 'Todos contra todos 4',
        total: 4,
        tamEquipo: 1,
        esLocal2J: false,
        limiteBajas: 10,
        descripcion: 'Meta: 10 bajas'
    },
    ffa5: {
        id: 'ffa5',
        tipo: 'ffa',
        etiqueta: 'Todos contra todos 5',
        total: 5,
        tamEquipo: 1,
        esLocal2J: false,
        limiteBajas: 10,
        descripcion: 'Meta: 10 bajas'
    },
    ffa6: {
        id: 'ffa6',
        tipo: 'ffa',
        etiqueta: 'Todos contra todos 6',
        total: 6,
        tamEquipo: 1,
        esLocal2J: false,
        limiteBajas: 10,
        descripcion: 'Meta: 10 bajas'
    },
    ffa7: {
        id: 'ffa7',
        tipo: 'ffa',
        etiqueta: 'Todos contra todos 7',
        total: 7,
        tamEquipo: 1,
        esLocal2J: false,
        limiteBajas: 10,
        descripcion: 'Meta: 10 bajas'
    },
    ffa8: {
        id: 'ffa8',
        tipo: 'ffa',
        etiqueta: 'Todos contra todos 8',
        total: 8,
        tamEquipo: 1,
        esLocal2J: false,
        limiteBajas: 10,
        descripcion: 'Meta: 10 bajas'
    }
};

export function obtenerConfigModo(modo) {
    return MODOS_JUEGO[modo] || MODOS_JUEGO['1j'];
}

export const CONFIG_DIFICULTAD = {
    facil: {
        velocidad: 1.5,
        cadencia: 25,
        precision: 0.6,
        daño: 8,
        strafeIntervalo: 180,
        saltoProbabilidad: 0.03,
        retiradaUmbral: 20,
        probabilidadEsquivar: 0.4
    },
    medio: {
        velocidad: 2,
        cadencia: 15,
        precision: 0.8,
        daño: 10,
        strafeIntervalo: 120,
        saltoProbabilidad: 0.05,
        retiradaUmbral: 30,
        probabilidadEsquivar: 0.6
    },
    dificil: {
        velocidad: 3.5,
        cadencia: 8,
        precision: 0.95,
        daño: 12,
        strafeIntervalo: 70,
        saltoProbabilidad: 0.1,
        retiradaUmbral: 40,
        probabilidadEsquivar: 0.85
    }
};