// ============================================================
// AUDIO PROCEDURAL (Web Audio API — optimizado con límite de voces
// y suspensión automática al silenciar o cambiar de pestaña)
// ============================================================

const CLAVE_SILENCIO = 'armorMayhem_audioSilenciado';
const MAX_VOCES_ACTIVAS = 12;

function limitar(valor, min, max) {
    return valor < min ? min : valor > max ? max : valor;
}

class GestorAudio {
    constructor() {
        this._ctx = null;
        this._master = null;
        this._compresor = null;
        this._bufferRuido = null;
        this._camara = null;
        this._vista = null;
        this._ultimoTiempo = new Map();
        this._silenciado = this._leerPreferenciaSilencio();
        this._vocesActivas = 0;
        this._oculto = false;
    }

    _leerPreferenciaSilencio() {
        try {
            return typeof localStorage !== 'undefined' && localStorage.getItem(CLAVE_SILENCIO) === '1';
        } catch {
            return false;
        }
    }

    _guardarPreferenciaSilencio() {
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(CLAVE_SILENCIO, this._silenciado ? '1' : '0');
            }
        } catch {
            // Ignorar errores de almacenamiento (modo privado, etc.)
        }
    }

    get silenciado() {
        return this._silenciado;
    }

    configurarCamara(camara, vista) {
        this._camara = camara;
        this._vista = vista;
    }

    _asegurarContexto() {
        if (typeof window === 'undefined' || this._silenciado || this._oculto) return null;
        if (!this._ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            this._ctx = new AudioCtx();

            this._master = this._ctx.createGain();
            this._master.gain.value = 0.45;

            this._compresor = this._ctx.createDynamicsCompressor();
            this._compresor.threshold.value = -14;
            this._compresor.knee.value = 18;
            this._compresor.ratio.value = 6;
            this._compresor.attack.value = 0.003;
            this._compresor.release.value = 0.15;

            this._master.connect(this._compresor);
            this._compresor.connect(this._ctx.destination);

            this._crearBufferRuido();
        }
        if (this._ctx.state === 'suspended' || this._ctx.state === 'interrupted') {
            this._ctx.resume().catch(() => {});
        }
        return this._ctx;
    }

    _crearBufferRuido() {
        const ctx = this._ctx;
        const longitud = ctx.sampleRate; // 1 segundo de ruido blanco reutilizable
        const buffer = ctx.createBuffer(1, longitud, ctx.sampleRate);
        const datos = buffer.getChannelData(0);
        for (let i = 0; i < longitud; i++) {
            datos[i] = Math.random() * 2 - 1;
        }
        this._bufferRuido = buffer;
    }

    desbloquear() {
        if (!this._silenciado && !this._oculto) {
            this._asegurarContexto();
        }
    }

    establecerOculto(oculto) {
        this._oculto = Boolean(oculto);
        if (!this._ctx) return;
        if (this._oculto) {
            if (this._ctx.state === 'running') {
                this._ctx.suspend().catch(() => {});
            }
        } else if (!this._silenciado && (this._ctx.state === 'suspended' || this._ctx.state === 'interrupted')) {
            this._ctx.resume().catch(() => {});
        }
    }

    establecerSilencio(silenciar) {
        this._silenciado = Boolean(silenciar);
        this._guardarPreferenciaSilencio();
        if (this._ctx && this._master) {
            const ahora = this._ctx.currentTime;
            this._master.gain.cancelScheduledValues(ahora);
            this._master.gain.setTargetAtTime(this._silenciado ? 0 : 0.45, ahora, 0.015);
            if (this._silenciado) {
                // Suspender el hilo de audio cuando está silenciado para 0% uso de CPU
                setTimeout(() => {
                    if (this._silenciado && this._ctx && this._ctx.state === 'running') {
                        this._ctx.suspend().catch(() => {});
                    }
                }, 80);
            } else if (!this._oculto && (this._ctx.state === 'suspended' || this._ctx.state === 'interrupted')) {
                this._ctx.resume().catch(() => {});
            }
        }
        return this._silenciado;
    }

    alternarSilencio() {
        const nuevoEstado = this.establecerSilencio(!this._silenciado);
        if (!nuevoEstado) {
            this.desbloquear();
        }
        return nuevoEstado;
    }

    _puedeReproducir(clave, enfriamientoMs, prioritario = false) {
        if (this._silenciado || this._oculto) return false;
        if (!prioritario && this._vocesActivas >= MAX_VOCES_ACTIVAS) return false;
        const ahora = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const previo = this._ultimoTiempo.get(clave) || 0;
        if (ahora - previo < enfriamientoMs) return false;
        this._ultimoTiempo.set(clave, ahora);
        return true;
    }

    _registrarVoz(nodoPrincipal, salida, panner) {
        this._vocesActivas++;
        nodoPrincipal.onended = () => {
            if (this._vocesActivas > 0) this._vocesActivas--;
            if (salida) {
                try { salida.disconnect(); } catch {}
            }
            if (panner) {
                try { panner.disconnect(); } catch {}
            }
        };
    }

    _calcularEspacial(mundoX) {
        let pan = 0;
        let atenuacion = 1;
        if (Number.isFinite(mundoX) && this._camara && this._vista && this._vista.width > 0) {
            const zoom = this._camara.zoom || 1;
            const vistaAncho = this._vista.width / zoom;
            const centroCamX = this._camara.x + vistaAncho * 0.5;
            const offsetNorm = (mundoX - centroCamX) / Math.max(vistaAncho * 0.55, 250);
            pan = limitar(offsetNorm, -0.82, 0.82);
            const exceso = Math.max(0, Math.abs(offsetNorm) - 1);
            atenuacion = Math.max(0.32, 1 / (1 + exceso * 0.65));
        }
        return { pan, atenuacion };
    }

    _crearSalida(mundoX, volumenBase = 1, descartarSiLejano = false) {
        const ctx = this._ctx;
        const { pan, atenuacion } = this._calcularEspacial(mundoX);

        // Si ya hay muchas voces activas en tiroteos 4v4/FFA8, omitir sonidos lejanos fuera de pantalla
        if (descartarSiLejano && this._vocesActivas >= 7 && atenuacion < 0.65) {
            return null;
        }

        const ganancia = ctx.createGain();
        ganancia.gain.value = volumenBase * atenuacion;

        // Evitar crear StereoPannerNode cuando el sonido está casi centrado
        let panner = null;
        if (Math.abs(pan) >= 0.05 && typeof ctx.createStereoPanner === 'function') {
            panner = ctx.createStereoPanner();
            panner.pan.value = pan;
            ganancia.connect(panner);
            panner.connect(this._master);
        } else {
            ganancia.connect(this._master);
        }

        return { nodo: ganancia, panner };
    }

    _crearRuido(inicio, duracion, tipoFiltro, freqInicio, freqFin, q, gainInicio, gainFin, destino) {
        if (!this._bufferRuido) return null;
        const ctx = this._ctx;
        const fuente = ctx.createBufferSource();
        fuente.buffer = this._bufferRuido;
        const offset = Math.random() * Math.max(0.01, this._bufferRuido.duration - duracion - 0.02);

        const filtro = ctx.createBiquadFilter();
        filtro.type = tipoFiltro;
        filtro.Q.value = q;
        filtro.frequency.setValueAtTime(Math.max(20, freqInicio), inicio);
        if (freqFin !== freqInicio) {
            filtro.frequency.exponentialRampToValueAtTime(Math.max(20, freqFin), inicio + duracion);
        }

        const env = ctx.createGain();
        env.gain.setValueAtTime(Math.max(0.0001, gainInicio), inicio);
        env.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainFin), inicio + duracion);

        fuente.connect(filtro);
        filtro.connect(env);
        env.connect(destino);

        fuente.start(inicio, offset, duracion + 0.02);
        fuente.stop(inicio + duracion + 0.02);
        return fuente;
    }

    reproducirDisparo({ x, tono = 1 } = {}) {
        const clave = `disparo_${Math.round(tono * 10)}`;
        if (!this._puedeReproducir(clave, 32)) return;
        // Límite global adicional para evitar picos de 30 nodos en el mismo frame
        if (!this._puedeReproducir('disparo_global', 18)) return;
        const ctx = this._asegurarContexto();
        if (!ctx) return;

        const salidaObj = this._crearSalida(x, 0.95, true);
        if (!salidaObj) return;
        const salida = salidaObj.nodo;

        const t = ctx.currentTime;
        const variacion = 0.94 + Math.random() * 0.12;
        const pitch = tono * variacion;

        // Cuerpo de pulso láser/balístico
        const osc = ctx.createOscillator();
        const filtro = ctx.createBiquadFilter();
        const env = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(680 * pitch, t);
        osc.frequency.exponentialRampToValueAtTime(125 * pitch, t + 0.075);

        filtro.type = 'lowpass';
        filtro.frequency.setValueAtTime(2400 * pitch, t);
        filtro.frequency.exponentialRampToValueAtTime(380, t + 0.08);

        env.gain.setValueAtTime(0.24, t);
        env.gain.exponentialRampToValueAtTime(0.0008, t + 0.085);

        osc.connect(filtro);
        filtro.connect(env);
        env.connect(salida);
        osc.start(t);
        osc.stop(t + 0.09);

        // Con carga baja de voces, añadir capas secundarias (clic y estallido de boca)
        if (this._vocesActivas < 6) {
            const clic = ctx.createOscillator();
            const envClic = ctx.createGain();
            clic.type = 'triangle';
            clic.frequency.setValueAtTime(1350 * pitch, t);
            clic.frequency.exponentialRampToValueAtTime(260 * pitch, t + 0.028);
            envClic.gain.setValueAtTime(0.17, t);
            envClic.gain.exponentialRampToValueAtTime(0.0008, t + 0.032);
            clic.connect(envClic);
            envClic.connect(salida);
            clic.start(t);
            clic.stop(t + 0.035);

            this._crearRuido(t, 0.045, 'bandpass', 1800 * pitch, 900 * pitch, 1.1, 0.16, 0.001, salida);
        }

        this._registrarVoz(osc, salida, salidaObj.panner);
    }

    reproducirImpactoPlataforma(x) {
        if (!this._puedeReproducir('impactoPlat', 40)) return;
        const ctx = this._asegurarContexto();
        if (!ctx) return;

        const salidaObj = this._crearSalida(x, 0.75, true);
        if (!salidaObj) return;
        const salida = salidaObj.nodo;

        const t = ctx.currentTime;
        const ping = ctx.createOscillator();
        const env = ctx.createGain();
        const fBase = 1550 + Math.random() * 550;
        ping.type = 'triangle';
        ping.frequency.setValueAtTime(fBase, t);
        ping.frequency.exponentialRampToValueAtTime(fBase * 0.48, t + 0.048);

        env.gain.setValueAtTime(0.11, t);
        env.gain.exponentialRampToValueAtTime(0.0008, t + 0.052);

        ping.connect(env);
        env.connect(salida);
        ping.start(t);
        ping.stop(t + 0.056);

        if (this._vocesActivas < 6) {
            this._crearRuido(t, 0.035, 'highpass', 2600, 1800, 0.9, 0.10, 0.001, salida);
        }

        this._registrarVoz(ping, salida, salidaObj.panner);
    }

    reproducirImpactoEntidad(x) {
        if (!this._puedeReproducir('impactoEnt', 32)) return;
        const ctx = this._asegurarContexto();
        if (!ctx) return;

        const salidaObj = this._crearSalida(x, 1, true);
        if (!salidaObj) return;
        const salida = salidaObj.nodo;

        const t = ctx.currentTime;
        const golpe = ctx.createOscillator();
        const envGolpe = ctx.createGain();
        golpe.type = 'sine';
        golpe.frequency.setValueAtTime(215, t);
        golpe.frequency.exponentialRampToValueAtTime(68, t + 0.075);

        envGolpe.gain.setValueAtTime(0.28, t);
        envGolpe.gain.exponentialRampToValueAtTime(0.0008, t + 0.08);

        golpe.connect(envGolpe);
        envGolpe.connect(salida);
        golpe.start(t);
        golpe.stop(t + 0.085);

        if (this._vocesActivas < 7) {
            const tick = ctx.createOscillator();
            const envTick = ctx.createGain();
            tick.type = 'triangle';
            tick.frequency.setValueAtTime(980, t);
            tick.frequency.exponentialRampToValueAtTime(620, t + 0.028);

            envTick.gain.setValueAtTime(0.14, t);
            envTick.gain.exponentialRampToValueAtTime(0.0008, t + 0.032);

            tick.connect(envTick);
            envTick.connect(salida);
            tick.start(t);
            tick.stop(t + 0.035);
        }

        this._registrarVoz(golpe, salida, salidaObj.panner);
    }

    reproducirSalto(x) {
        if (!this._puedeReproducir('salto', 75)) return;
        const ctx = this._asegurarContexto();
        if (!ctx) return;

        const salidaObj = this._crearSalida(x, 0.8, true);
        if (!salidaObj) return;
        const salida = salidaObj.nodo;

        const t = ctx.currentTime;

        let nodoFinal = null;
        if (this._bufferRuido && this._vocesActivas < 7) {
            const fuente = ctx.createBufferSource();
            fuente.buffer = this._bufferRuido;
            const offset = Math.random() * Math.max(0.01, this._bufferRuido.duration - 0.2);

            const filtro = ctx.createBiquadFilter();
            filtro.type = 'bandpass';
            filtro.Q.value = 1.3;
            filtro.frequency.setValueAtTime(380, t);
            filtro.frequency.exponentialRampToValueAtTime(1050, t + 0.045);
            filtro.frequency.exponentialRampToValueAtTime(320, t + 0.16);

            const env = ctx.createGain();
            env.gain.setValueAtTime(0.01, t);
            env.gain.linearRampToValueAtTime(0.17, t + 0.02);
            env.gain.exponentialRampToValueAtTime(0.0008, t + 0.165);

            fuente.connect(filtro);
            filtro.connect(env);
            env.connect(salida);
            fuente.start(t, offset, 0.18);
            fuente.stop(t + 0.18);
            nodoFinal = fuente;
        }

        const hum = ctx.createOscillator();
        const envHum = ctx.createGain();
        hum.type = 'sine';
        hum.frequency.setValueAtTime(115, t);
        hum.frequency.exponentialRampToValueAtTime(195, t + 0.06);
        hum.frequency.exponentialRampToValueAtTime(125, t + 0.14);

        envHum.gain.setValueAtTime(0.12, t);
        envHum.gain.exponentialRampToValueAtTime(0.0008, t + 0.145);

        hum.connect(envHum);
        envHum.connect(salida);
        hum.start(t);
        hum.stop(t + 0.15);

        this._registrarVoz(nodoFinal || hum, salida, salidaObj.panner);
    }

    reproducirMuerte(x) {
        if (!this._puedeReproducir('muerte', 80, true)) return;
        const ctx = this._asegurarContexto();
        if (!ctx) return;

        const salidaObj = this._crearSalida(x, 1.05, false);
        const salida = salidaObj.nodo;
        const t = ctx.currentTime;

        const boom = ctx.createOscillator();
        const envBoom = ctx.createGain();
        boom.type = 'sine';
        boom.frequency.setValueAtTime(150, t);
        boom.frequency.exponentialRampToValueAtTime(30, t + 0.36);

        envBoom.gain.setValueAtTime(0.42, t);
        envBoom.gain.exponentialRampToValueAtTime(0.0008, t + 0.38);

        boom.connect(envBoom);
        envBoom.connect(salida);
        boom.start(t);
        boom.stop(t + 0.4);

        this._crearRuido(t, 0.35, 'lowpass', 1500, 170, 0.8, 0.32, 0.001, salida);

        const apagado = ctx.createOscillator();
        const filtroApagado = ctx.createBiquadFilter();
        const envApagado = ctx.createGain();
        apagado.type = 'sawtooth';
        apagado.frequency.setValueAtTime(520, t);
        apagado.frequency.exponentialRampToValueAtTime(95, t + 0.28);

        filtroApagado.type = 'lowpass';
        filtroApagado.frequency.setValueAtTime(1200, t);
        filtroApagado.frequency.exponentialRampToValueAtTime(220, t + 0.28);

        envApagado.gain.setValueAtTime(0.11, t);
        envApagado.gain.exponentialRampToValueAtTime(0.0008, t + 0.29);

        apagado.connect(filtroApagado);
        filtroApagado.connect(envApagado);
        envApagado.connect(salida);
        apagado.start(t);
        apagado.stop(t + 0.3);

        this._registrarVoz(boom, salida, salidaObj.panner);
    }

    reproducirReaparicion(x) {
        if (!this._puedeReproducir('reaparicion', 100)) return;
        const ctx = this._asegurarContexto();
        if (!ctx) return;

        const salidaObj = this._crearSalida(x, 0.75, true);
        if (!salidaObj) return;
        const salida = salidaObj.nodo;
        const t = ctx.currentTime;

        const pares = [[330, 660], [495, 990]];
        let ultimo = null;
        for (let i = 0; i < pares.length; i++) {
            const [fIni, fFin] = pares[i];
            const osc = ctx.createOscillator();
            const env = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(fIni, t);
            osc.frequency.exponentialRampToValueAtTime(fFin, t + 0.2);

            env.gain.setValueAtTime(0.001, t);
            env.gain.linearRampToValueAtTime(0.10, t + 0.045);
            env.gain.exponentialRampToValueAtTime(0.0008, t + 0.22);

            osc.connect(env);
            env.connect(salida);
            osc.start(t);
            osc.stop(t + 0.24);
            ultimo = osc;
        }
        if (ultimo) {
            this._registrarVoz(ultimo, salida, salidaObj.panner);
        }
    }

    reproducirClicUI() {
        if (!this._puedeReproducir('uiClic', 30, true)) return;
        const ctx = this._asegurarContexto();
        if (!ctx) return;

        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(640, t);
        osc.frequency.exponentialRampToValueAtTime(900, t + 0.038);

        env.gain.setValueAtTime(0.14, t);
        env.gain.exponentialRampToValueAtTime(0.0008, t + 0.045);

        osc.connect(env);
        env.connect(this._master);
        osc.start(t);
        osc.stop(t + 0.05);
    }

    reproducirInicioPartida() {
        if (!this._puedeReproducir('inicioPartida', 150, true)) return;
        const ctx = this._asegurarContexto();
        if (!ctx) return;

        const t = ctx.currentTime;
        const notas = [440, 554.37, 659.25];
        for (let idx = 0; idx < notas.length; idx++) {
            const inicio = t + idx * 0.055;
            const osc = ctx.createOscillator();
            const env = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(notas[idx], inicio);

            env.gain.setValueAtTime(0.001, inicio);
            env.gain.linearRampToValueAtTime(0.16, inicio + 0.012);
            env.gain.exponentialRampToValueAtTime(0.0008, inicio + 0.16);

            osc.connect(env);
            env.connect(this._master);
            osc.start(inicio);
            osc.stop(inicio + 0.17);
        }
    }

    reproducirCamaraLenta() {
        if (!this._puedeReproducir('camaraLenta', 400, true)) return;
        const ctx = this._asegurarContexto();
        if (!ctx) return;

        const t = ctx.currentTime;
        const sub = ctx.createOscillator();
        const filtroSub = ctx.createBiquadFilter();
        const envSub = ctx.createGain();

        sub.type = 'triangle';
        sub.frequency.setValueAtTime(220, t);
        sub.frequency.exponentialRampToValueAtTime(48, t + 0.72);

        filtroSub.type = 'lowpass';
        filtroSub.frequency.setValueAtTime(900, t);
        filtroSub.frequency.exponentialRampToValueAtTime(140, t + 0.72);

        envSub.gain.setValueAtTime(0.001, t);
        envSub.gain.linearRampToValueAtTime(0.24, t + 0.04);
        envSub.gain.exponentialRampToValueAtTime(0.0008, t + 0.78);

        sub.connect(filtroSub);
        filtroSub.connect(envSub);
        envSub.connect(this._master);
        sub.start(t);
        sub.stop(t + 0.8);

        this._crearRuido(t, 0.55, 'lowpass', 1100, 160, 1.2, 0.12, 0.001, this._master);
    }

    reproducirFinPartida(resultado = 'victoria') {
        if (!this._puedeReproducir('finPartida', 250, true)) return;
        const ctx = this._asegurarContexto();
        if (!ctx) return;

        const t = ctx.currentTime;
        const secuencias = {
            victoria: { notas: [523.25, 659.25, 783.99, 1046.5], paso: 0.095, tipo: 'triangle', dur: 0.28 },
            derrota: { notas: [392, 349.23, 311.13, 261.63], paso: 0.12, tipo: 'sawtooth', dur: 0.30 },
            empate: { notas: [440, 523.25, 440], paso: 0.11, tipo: 'triangle', dur: 0.24 }
        };
        const cfg = secuencias[resultado] || secuencias.victoria;

        for (let idx = 0; idx < cfg.notas.length; idx++) {
            const inicio = t + idx * cfg.paso;
            const esUltima = idx === cfg.notas.length - 1;
            const dur = esUltima ? cfg.dur * 1.45 : cfg.dur;

            const osc = ctx.createOscillator();
            const filtro = ctx.createBiquadFilter();
            const env = ctx.createGain();

            osc.type = cfg.tipo;
            osc.frequency.setValueAtTime(cfg.notas[idx], inicio);

            filtro.type = 'lowpass';
            filtro.frequency.value = cfg.tipo === 'sawtooth' ? 1100 : 3200;

            env.gain.setValueAtTime(0.001, inicio);
            env.gain.linearRampToValueAtTime(cfg.tipo === 'sawtooth' ? 0.14 : 0.18, inicio + 0.015);
            env.gain.exponentialRampToValueAtTime(0.0008, inicio + dur);

            osc.connect(filtro);
            filtro.connect(env);
            env.connect(this._master);

            osc.start(inicio);
            osc.stop(inicio + dur + 0.02);
        }
    }
}

export const audio = new GestorAudio();
