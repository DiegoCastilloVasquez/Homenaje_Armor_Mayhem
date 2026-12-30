// ============================================================
// CLASE ENEMIGO (BOT — IA optimizada sin asignaciones y con caché LOS)
// ============================================================
import { MAPA_ANCHO, RADIO_PROYECTIL, CONFIG_DIFICULTAD } from '../constants.js?v=8.0';
import { Entidad } from './Entity.js?v=8.0';

let contadorBotsCreados = 0;

export class Enemigo extends Entidad {
    constructor(props, refs = {}) {
        super(props);
        this.refs = refs;
        this.tonoArma = props.tonoArma !== undefined ? props.tonoArma : 0.84;
        this.apuntado = { x: props.x, y: props.y + props.alto / 2 };
        this.rangoDeVision = props.rangoDeVision || 500;
        this.rangoDeAtaque = props.rangoDeAtaque || 400;
        this.objetivoActual = null;
        this.contadorDecision = 0;
        this.direccionInactiva = Math.random() > 0.5 ? 1 : -1;
        this.contadorStrafe = 0;
        this.direccionStrafe = Math.random() > 0.5 ? 1 : -1;
        this._dificultadAplicada = null;
        this._decisionesProyectil = new WeakMap();
        this._quiereDisparar = false;
        this._tiempoEscapeBorde = 0;
        this._dirEscapeBorde = 1;

        // Escalonamiento de re-selección de objetivo y caché de LOS dentro del mismo frame
        this._cooldownObjetivo = (contadorBotsCreados++) % 6;
        this._losObj = null;
        this._losVal = false;
        this._losStamp = -1;
        this._frameStamp = 0;
        this._amenazaBuffer = { proyectil: null, hitX: 0, hitY: 0, xImpacto: 0, tHit: 0 };

        this._actualizarConfig();
    }

    _actualizarConfig() {
        const dif = this.refs.dificultadActual || 'medio';
        if (this._dificultadAplicada === dif && this.config) return;
        this._dificultadAplicada = dif;
        this.config = CONFIG_DIFICULTAD[dif] || CONFIG_DIFICULTAD.medio;
        this.velocidadMax = this.config.velocidad;
        this.arma.cadencia = this.config.cadencia;
    }

    actualizar(dt, plataformas) {
        this._frameStamp++;
        this._actualizarConfig();
        super.actualizar(dt, plataformas);
    }

    reaparecer(puntosDeReaparicion = this.puntosDeReaparicion) {
        super.reaparecer(puntosDeReaparicion);
        this._cooldownObjetivo = 0;
        this._losStamp = -1;
        this._actualizarApuntado(this.objetivoActual);
    }

    _obtenerObjetivosCandidatos() {
        if (this.objetivos && this.objetivos.length > 0) {
            return this.objetivos;
        }
        return this.refs.jugador ? [this.refs.jugador] : [];
    }

    seleccionarObjetivo(plataformas, dt = 1) {
        this._cooldownObjetivo -= dt;
        const actual = this.objetivoActual;
        if (this._cooldownObjetivo > 0 && actual && !actual.muerto) {
            return actual;
        }
        this._cooldownObjetivo = 5;

        const candidatos = this._obtenerObjetivosCandidatos();
        const len = candidatos.length;
        if (len === 0) {
            this.objetivoActual = null;
            return null;
        }
        if (len === 1) {
            const unico = candidatos[0];
            this.objetivoActual = (unico && !unico.muerto && this.esEnemigo(unico)) ? unico : null;
            return this.objetivoActual;
        }

        const miX = this.posicion.x + this.ancho * 0.5;
        const miY = this.posicion.y + this.alto * 0.5;
        const rangoVisSq = this.rangoDeVision * this.rangoDeVision;

        let mejor = null;
        let mejorPuntaje = Infinity;

        for (let i = 0; i < len; i++) {
            const obj = candidatos[i];
            if (!obj || obj.muerto || !this.esEnemigo(obj)) continue;

            const dx = (obj.posicion.x + obj.ancho * 0.5) - miX;
            const dy = (obj.posicion.y + obj.alto * 0.5) - miY;
            const distSq = dx * dx + dy * dy;
            const dist = Math.sqrt(distSq);

            let puntaje = dist;
            if (obj.salud < obj.saludMaxima * 0.3) {
                puntaje -= 120;
            }
            if (obj === actual) {
                puntaje -= 90;
            }
            // Solo evaluar raycast LOS si podría mejorar el mejor puntaje actual
            if (distSq <= rangoVisSq && puntaje - 220 < mejorPuntaje) {
                if (this.tieneLineaDeVision(obj, plataformas)) {
                    puntaje -= 220;
                }
            }

            if (puntaje < mejorPuntaje) {
                mejorPuntaje = puntaje;
                mejor = obj;
            }
        }

        this.objetivoActual = mejor;
        return mejor;
    }

    _actualizarApuntado(objetivo) {
        if (objetivo && !objetivo.muerto) {
            this.apuntado.x = objetivo.posicion.x + objetivo.ancho * 0.5;
            this.apuntado.y = objetivo.posicion.y + objetivo.alto * 0.5;
        } else {
            const hombro = this.obtenerHombro();
            this.apuntado.x = hombro.x + this.direccionInactiva * 100;
            this.apuntado.y = hombro.y;
        }
    }

    _procesarMovimiento(dt, plataformas) {
        const objetivo = this.seleccionarObjetivo(plataformas, dt);
        this._quiereDisparar = false;
        if (this._tiempoEscapeBorde > 0) {
            this._tiempoEscapeBorde = Math.max(0, this._tiempoEscapeBorde - dt);
        }

        this._actualizarApuntado(objetivo);
        this.tomarDecisiones(dt, plataformas, objetivo);
        this._acelerando = Math.abs(this.velocidad.x) > 0;
    }

    _procesarAcciones(_dt, plataformas) {
        const objetivo = this.objetivoActual;
        if (!objetivo || objetivo.muerto) return;

        this._actualizarApuntado(objetivo);
        if (this._quiereDisparar && !objetivo.muerto) {
            this.disparar(plataformas, objetivo);
        }
    }

    _obtenerPlataformaEncima(plataformas) {
        if (!plataformas || plataformas.length === 0) return null;
        let masCercana = null;
        let menorGap = Infinity;
        const xMin = this.posicion.x + 4;
        const xMax = this.posicion.x + this.ancho - 4;
        const miY = this.posicion.y;

        for (let i = 0, len = plataformas.length; i < len; i++) {
            const plat = plataformas[i];
            if (xMax > plat.posicion.x && xMin < plat.posicion.x + plat.ancho) {
                const gapY = miY - (plat.posicion.y + plat.alto);
                if (gapY >= 0 && gapY < 165 && gapY < menorGap) {
                    menorGap = gapY;
                    masCercana = plat;
                }
            }
        }
        return masCercana;
    }

    _direccionSalidaTecho(plat) {
        const distIzq = (this.posicion.x + this.ancho) - plat.posicion.x;
        const distDer = (plat.posicion.x + plat.ancho) - this.posicion.x;
        if (distIzq <= distDer) {
            return this.posicion.x > 40 ? -1 : 1;
        }
        return this.posicion.x + this.ancho < MAPA_ANCHO - 40 ? 1 : -1;
    }

    _segmentoIntersectaRect(x1, y1, x2, y2, rx, ry, rw, rh) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        let tMin = 0;
        let tMax = 1;

        if (dx > -1e-8 && dx < 1e-8) {
            if (x1 < rx || x1 > rx + rw) return false;
        } else {
            const invDx = 1 / dx;
            let t1 = (rx - x1) * invDx;
            let t2 = (rx + rw - x1) * invDx;
            if (t1 > t2) {
                const tmp = t1;
                t1 = t2;
                t2 = tmp;
            }
            if (t1 > tMin) tMin = t1;
            if (t2 < tMax) tMax = t2;
            if (tMin > tMax) return false;
        }

        if (dy > -1e-8 && dy < 1e-8) {
            if (y1 < ry || y1 > ry + rh) return false;
        } else {
            const invDy = 1 / dy;
            let t1 = (ry - y1) * invDy;
            let t2 = (ry + rh - y1) * invDy;
            if (t1 > t2) {
                const tmp = t1;
                t1 = t2;
                t2 = tmp;
            }
            if (t1 > tMin) tMin = t1;
            if (t2 < tMax) tMax = t2;
            if (tMin > tMax) return false;
        }

        return true;
    }

    tieneLineaDeVision(objetivo, plataformas) {
        if (!objetivo || !plataformas || plataformas.length === 0) return true;
        if (this._losStamp === this._frameStamp && this._losObj === objetivo) {
            return this._losVal;
        }
        const hombro = this.obtenerHombro();
        const tx = objetivo.posicion.x + objetivo.ancho * 0.5;
        const ty = objetivo.posicion.y + objetivo.alto * 0.5;

        const resultado = !this._trayectoriaBloqueadaPorPlataforma(hombro.x, hombro.y, tx, ty, RADIO_PROYECTIL, plataformas);
        this._losObj = objetivo;
        this._losVal = resultado;
        this._losStamp = this._frameStamp;
        return resultado;
    }

    disparar(plataformas, objetivo = this.objetivoActual) {
        if (this.esperaDisparo > 0) return;
        if (this.arma.ultimoDisparo >= this.arma.cadencia) {
            if (plataformas && objetivo && !this.tieneLineaDeVision(objetivo, plataformas)) {
                return;
            }
            const desviacion = Math.random() > this.config.precision ? (Math.random() - 0.5) * 0.4 : 0;
            super.disparar(plataformas, this.config.daño, desviacion);
        }
    }

    tomarDecisiones(dt, plataformas, objetivo = this.objetivoActual) {
        const config = this.config;

        if (this.intentarEsquivar(plataformas)) {
            return;
        }

        if (!objetivo || objetivo.muerto) {
            this.comportamientoInactivo(dt, null);
            return;
        }

        const distanciaX = objetivo.posicion.x - this.posicion.x;
        const distanciaY = objetivo.posicion.y - this.posicion.y;
        const distanciaSq = distanciaX * distanciaX + distanciaY * distanciaY;

        if (distanciaSq > this.rangoDeVision * this.rangoDeVision) {
            this.comportamientoInactivo(dt, objetivo);
            return;
        }

        if (this.salud < this.saludMaxima * (config.retiradaUmbral * 0.01) && distanciaSq < 90000) {
            this.comportamientoRetirada(distanciaX, plataformas);
            return;
        }

        if (objetivo.salud < objetivo.saludMaxima * 0.3 && distanciaSq < 160000) {
            this.comportamientoAgresivo(distanciaX, distanciaY, dt, config, plataformas, objetivo);
            return;
        }

        this.comportamientoCombate(distanciaX, distanciaY, Math.sqrt(distanciaSq), dt, config, plataformas);
    }

    comportamientoInactivo(dt, objetivoLejano = null) {
        if (this.enElSuelo && (this.bloqueadoHorizontal || Math.random() < 0.008 * dt)) {
            this.saltar();
        }
        this.contadorDecision += dt;
        if (this.bloqueadoHorizontal) {
            this.contadorDecision = 0;
            this.direccionInactiva *= -1;
        } else if (this.contadorDecision >= 100) {
            this.contadorDecision = 0;
            if (objetivoLejano && !objetivoLejano.muerto && Math.random() < 0.72) {
                this.direccionInactiva = objetivoLejano.posicion.x >= this.posicion.x ? 1 : -1;
            } else {
                this.direccionInactiva = Math.random() > 0.5 ? 1 : -1;
            }
        }
        const factorVelocidad = objetivoLejano ? 0.75 : 0.5;
        this.velocidad.x = this.direccionInactiva * this.velocidadMax * factorVelocidad;
    }

    intentarEsquivar(plataformas) {
        const amenaza = this.encontrarAmenazaProyectil(plataformas);
        if (!amenaza) return false;

        const { proyectil, hitY, xImpacto } = amenaza;
        const centroX = this.posicion.x + this.ancho * 0.5;
        const centroY = this.posicion.y + this.alto * 0.5;
        const vx = proyectil.velocidad.x;
        const vy = proyectil.velocidad.y;

        let esquivando = false;
        const esAmenazaHorizontal = Math.abs(vx) > Math.abs(vy);

        if (esAmenazaHorizontal) {
            if (this.enElSuelo && hitY >= centroY - 15 && !this._obtenerPlataformaEncima(plataformas)) {
                this.saltar();
                this.enElSuelo = false;
                esquivando = true;
            } else if (!this.enElSuelo) {
                let dirEscape = vx > 0 ? 1 : -1;
                if (dirEscape === 1 && this.posicion.x + this.ancho >= MAPA_ANCHO - 2) {
                    dirEscape = -1;
                } else if (dirEscape === -1 && this.posicion.x <= 2) {
                    dirEscape = 1;
                }
                this.velocidad.x = dirEscape * this.velocidadMax * 1.2;
                esquivando = true;
            }
        } else {
            let dirEscape = centroX >= xImpacto ? 1 : -1;
            if (dirEscape === 1 && this.posicion.x + this.ancho >= MAPA_ANCHO - 2) {
                dirEscape = -1;
            } else if (dirEscape === -1 && this.posicion.x <= 2) {
                dirEscape = 1;
            }
            this.velocidad.x = dirEscape * this.velocidadMax * 1.5;
            esquivando = true;
        }

        return esquivando;
    }

    _trayectoriaBloqueadaPorPlataforma(x1, y1, x2, y2, radio, plataformas) {
        if (!plataformas || plataformas.length === 0) return false;
        const minX = (x1 < x2 ? x1 : x2) - radio;
        const maxX = (x1 > x2 ? x1 : x2) + radio;
        const minY = (y1 < y2 ? y1 : y2) - radio;
        const maxY = (y1 > y2 ? y1 : y2) + radio;
        const r2 = radio * 2;

        for (let i = 0, len = plataformas.length; i < len; i++) {
            const plat = plataformas[i];
            const px = plat.posicion.x;
            const py = plat.posicion.y;
            // Descarte rápido por AABB antes del test exacto de segmento
            if (maxX < px || minX > px + plat.ancho || maxY < py || minY > py + plat.alto) {
                continue;
            }
            if (this._segmentoIntersectaRect(
                x1, y1, x2, y2,
                px - radio, py - radio,
                plat.ancho + r2, plat.alto + r2
            )) {
                return true;
            }
        }
        return false;
    }

    encontrarAmenazaProyectil(plataformas) {
        const proyectiles = this.refs.proyectiles;
        if (!proyectiles || proyectiles.length === 0) return null;

        const centroX = this.posicion.x + this.ancho * 0.5;
        const centroY = this.posicion.y + this.alto * 0.5;
        const buf = this._amenazaBuffer;
        let encontrada = false;
        let menorTiempo = Infinity;

        for (let i = 0, len = proyectiles.length; i < len; i++) {
            const p = proyectiles[i];
            if (p.propietario === this || this.esAliado(p.propietario)) continue;
            const dx = p.posicion.x - centroX;
            const dy = p.posicion.y - centroY;
            if (dx * dx + dy * dy >= 22500) continue; // 150^2

            const vx = p.velocidad.x;
            const vy = p.velocidad.y;
            const rapidezSq = vx * vx + vy * vy;
            if (rapidezSq === 0) continue;

            const productoPunto = dx * vx + dy * vy;
            if (productoPunto >= 0) continue;

            const tMax = 150 / Math.sqrt(rapidezSq);
            const finX = p.posicion.x + vx * tMax;
            const finY = p.posicion.y + vy * tMax;
            const margen = p.radio + 6;
            if (!this._segmentoIntersectaRect(
                p.posicion.x, p.posicion.y, finX, finY,
                this.posicion.x - margen, this.posicion.y - margen,
                this.ancho + margen * 2, this.alto + margen * 2
            )) {
                continue;
            }

            const tHit = -productoPunto / rapidezSq;
            if (tHit >= menorTiempo) continue;

            const hitX = p.posicion.x + vx * tHit;
            const hitY = p.posicion.y + vy * tHit;

            if (this._trayectoriaBloqueadaPorPlataforma(p.posicion.x, p.posicion.y, hitX, hitY, p.radio, plataformas)) {
                continue;
            }

            const registro = this._decisionesProyectil.get(p);
            const gen = p.gen || 0;
            let esquivar;
            if (registro !== undefined && Math.abs(registro) === gen) {
                esquivar = registro > 0;
            } else {
                esquivar = Math.random() < this.config.probabilidadEsquivar;
                this._decisionesProyectil.set(p, esquivar ? gen : -gen);
            }
            if (!esquivar) continue;

            const tVertical = Math.abs(vy) > 1e-6 ? (centroY - p.posicion.y) / vy : -1;
            const xImpacto = tVertical > 0 ? p.posicion.x + vx * tVertical : hitX;

            menorTiempo = tHit;
            buf.proyectil = p;
            buf.hitX = hitX;
            buf.hitY = hitY;
            buf.xImpacto = xImpacto;
            buf.tHit = tHit;
            encontrada = true;
        }
        return encontrada ? buf : null;
    }

    comportamientoRetirada(distanciaX, plataformas) {
        const enBordeIzq = this.posicion.x <= 2;
        const enBordeDer = this.posicion.x + this.ancho >= MAPA_ANCHO - 2;
        let dirHuida = Math.abs(distanciaX) > 5 ? (distanciaX > 0 ? -1 : 1) : this.direccionStrafe;

        if (this._tiempoEscapeBorde > 0) {
            dirHuida = this._dirEscapeBorde;
            if ((dirHuida < 0 && enBordeIzq) || (dirHuida > 0 && enBordeDer)) {
                this._tiempoEscapeBorde = 0;
            }
        } else if ((dirHuida < 0 && enBordeIzq) || (dirHuida > 0 && enBordeDer)) {
            this._dirEscapeBorde = enBordeIzq ? 1 : -1;
            this._tiempoEscapeBorde = 45;
            dirHuida = this._dirEscapeBorde;
            if (this.enElSuelo && !this._obtenerPlataformaEncima(plataformas)) {
                this.saltar();
            }
        } else if (this.bloqueadoHorizontal && this.enElSuelo) {
            const techo = this._obtenerPlataformaEncima(plataformas);
            if (techo) {
                dirHuida = this._direccionSalidaTecho(techo);
            } else {
                this.saltar();
            }
        }

        this.velocidad.x = dirHuida * this.velocidadMax * 0.8;
        this._quiereDisparar = true;
    }

    comportamientoAgresivo(distanciaX, distanciaY, dt, config, plataformas, objetivo = this.objetivoActual) {
        const tieneLOS = !plataformas || !objetivo || this.tieneLineaDeVision(objetivo, plataformas);
        if (!tieneLOS) {
            this.contadorStrafe += dt;
            if (this.bloqueadoHorizontal || this.contadorStrafe >= config.strafeIntervalo) {
                this.contadorStrafe = 0;
                this.direccionStrafe *= -1;
            }
            this.velocidad.x = this.direccionStrafe * this.velocidadMax;
        } else if (Math.abs(distanciaX) > 10) {
            const direccion = distanciaX > 0 ? 1 : -1;
            this.velocidad.x = direccion * this.velocidadMax * 1.3;
        } else {
            this.velocidad.x = 0;
        }

        if (this.enElSuelo) {
            const techo = distanciaY < -60 ? this._obtenerPlataformaEncima(plataformas) : null;
            if (techo) {
                this.velocidad.x = this._direccionSalidaTecho(techo) * this.velocidadMax;
            } else if ((distanciaY < -60 || this.bloqueadoHorizontal || Math.abs(distanciaX) > 200) && Math.random() < config.saltoProbabilidad * dt) {
                this.saltar();
            }
        }

        this._quiereDisparar = true;
    }

    comportamientoCombate(distanciaX, distanciaY, distanciaTotal, dt, config, plataformas) {
        this.contadorStrafe += dt;
        if (this.contadorStrafe >= config.strafeIntervalo) {
            this.contadorStrafe = 0;
            if (Math.random() < 0.4) {
                this.direccionStrafe *= -1;
            }
        }

        const rangoDisparoOptimo = 250;
        const cercaDelJugador = distanciaTotal < rangoDisparoOptimo;
        const lejosDelJugador = distanciaTotal > rangoDisparoOptimo + 100;

        if (lejosDelJugador) {
            if (Math.abs(distanciaX) > 10) {
                const direccion = distanciaX > 0 ? 1 : -1;
                this.velocidad.x = direccion * this.velocidadMax;
            } else {
                this.velocidad.x = 0;
            }
        } else if (cercaDelJugador) {
            this.velocidad.x = this.direccionStrafe * this.velocidadMax * 0.7;
        } else {
            const direccionJugador = Math.abs(distanciaX) > 10 ? (distanciaX > 0 ? 1 : -1) : 0;
            this.velocidad.x = (this.direccionStrafe * this.velocidadMax * 0.5) + (direccionJugador * this.velocidadMax * 0.3);
        }

        if (this.enElSuelo) {
            const estaBloqueado = this.bloqueadoHorizontal && Math.abs(distanciaX) > 30;
            const techo = distanciaY < -50 ? this._obtenerPlataformaEncima(plataformas) : null;
            if (techo) {
                this.velocidad.x = this._direccionSalidaTecho(techo) * this.velocidadMax;
            } else if ((distanciaY < -50 || estaBloqueado) && Math.random() < config.saltoProbabilidad * dt) {
                this.saltar();
            }
        }

        if (distanciaTotal < this.rangoDeAtaque) {
            this._quiereDisparar = true;
        }
    }
}
