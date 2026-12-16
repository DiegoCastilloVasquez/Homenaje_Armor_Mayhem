// ============================================================
// CLASE ENTIDAD (base para jugadores y enemigos)
// ============================================================
import { GRAVEDAD, VEL_CAIDA_MAX, FRICCION_SUELO, FRICCION_AIRE, VEL_PROYECTIL, MAPA_ANCHO, MAPA_ALTO } from '../constants.js?v=4.0';
import { Proyectil } from '../objects/Projectile.js?v=4.0';
import { Particula } from '../objects/Particle.js?v=4.0';

export class Entidad {
    constructor({ x, y, ancho, alto, color, velocidadMax = 5, salud = 100, listaProyectiles = null, listaParticulas = null }) {
        this.posicion = { x, y };
        this.velocidad = { x: 0, y: 0 };
        this.ancho = ancho;
        this.alto = alto;
        this.colorBase = color;
        this.velocidadMax = velocidadMax;
        this.salud = salud;
        this.saludMaxima = salud;
        this.enElSuelo = false;
        this.bloqueadoHorizontal = false;
        this.muerto = false;
        this.tiempoReaparicion = 0;
        this.orientacion = 1;
        this._listaParticulas = listaParticulas;
        this.tiempo = 0;
        this.tiempoFlashDaño = 0;
        this.arma = {
            cadencia: 10,
            ultimoDisparo: 100,
            listaProyectiles: listaProyectiles,
            longitudCanon: 48
        };
        this.callbackMuerte = null;
        this.puntosDeReaparicion = null;
        this.objetivos = [];
        this.apuntado = { x: x + ancho / 2 + 1, y: y + alto / 2 };
    }

    obtenerHombro() {
        return {
            x: this.posicion.x + this.ancho / 2,
            y: this.posicion.y + this.alto * 0.28 + 5
        };
    }

    dibujar(ctx) {
        const px = this.posicion.x;
        const py = this.posicion.y;
        const ancho = this.ancho;
        const alto = this.alto;

        const tiempo = this.tiempo;
        const enElSuelo = this.enElSuelo;
        const estaCorriendo = Math.abs(this.velocidad.x) > 0.4 && enElSuelo;
        const disparando = this.arma.ultimoDisparo < 3;
        const recibiendoDaño = this.tiempoFlashDaño > 0;

        const centroX = ancho / 2;
        const bobbingY = estaCorriendo || !enElSuelo ? 0 : Math.sin(tiempo * 2.5) * 0.7;
        const torsoY = alto * 0.28 + bobbingY;

        // Punto de anclaje del hombro para apuntado 360°
        const hombroGlobalX = px + centroX;
        const hombroGlobalY = py + torsoY + 5;
        const angulo = Math.atan2(this.apuntado.y - hombroGlobalY, this.apuntado.x - hombroGlobalX);

        // Orientación según el ángulo de apuntado
        const anguloNorm = ((angulo % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const miraDerecha = anguloNorm <= Math.PI / 2 || anguloNorm >= Math.PI * 1.5;
        const orientacion = miraDerecha ? 1 : -1;
        this.orientacion = orientacion;

        ctx.save();
        ctx.translate(px, py);

        // Paleta secundaria y terciaria basada en el color de equipo
        const parseCanal = (hex, fallback) => {
            const val = parseInt(hex, 16);
            return Number.isNaN(val) ? fallback : val;
        };
        const r = parseCanal(this.colorBase.substring(1, 3), 52);
        const g = parseCanal(this.colorBase.substring(3, 5), 152);
        const b = parseCanal(this.colorBase.substring(5, 7), 219);

        // Efecto Hit-Flash de alto rendimiento (sin ctx.filter para evitar caídas de FPS y tirones)
        const colorArmorBase = recibiendoDaño ? '#ffffff' : this.colorBase;
        const colorOscuro = recibiendoDaño ? '#d5e0ea' : `rgb(${Math.max(12, r - 55)}, ${Math.max(12, g - 55)}, ${Math.max(12, b - 55)})`;
        const colorBrillo = recibiendoDaño ? '#ffffff' : `rgb(${Math.min(255, r + 45)}, ${Math.min(255, g + 45)}, ${Math.min(255, b + 45)})`;
        const colorChasis = recibiendoDaño ? '#4a5568' : '#191d24'; // Grafito militar oscuro
        const colorPlacas = recibiendoDaño ? '#9aa5b5' : '#2c3442'; // Placas balísticas secundarias
        const colorVisor = recibiendoDaño ? '#ffffff' : '#00f6ff';  // Visor Neón Cian clásico

        const caderaY = alto * 0.60 + bobbingY;

        // -------------------------------------------------------------
        // 1. JETPACK (Espalda)
        // -------------------------------------------------------------
        const jetpackX = orientacion === 1 ? centroX - 17 : centroX + 8;
        const jetpackY = alto * 0.23 + bobbingY;
        const jetpackAncho = 9;
        const jetpackAlto = 22;

        ctx.fillStyle = '#222831';
        ctx.strokeStyle = '#12161c';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(jetpackX, jetpackY, jetpackAncho, jetpackAlto, 3);
        ctx.fill();
        ctx.stroke();

        // Banda luminosa del jetpack
        ctx.fillStyle = colorVisor;
        ctx.fillRect(jetpackX + 2, jetpackY + 4, jetpackAncho - 4, 2.5);

        // Boquilla inferior
        ctx.fillStyle = '#111';
        ctx.fillRect(jetpackX + 1.5, jetpackY + jetpackAlto, jetpackAncho - 3, 4);

        // Llama de plasma procedural al saltar / estar en el aire
        if (!enElSuelo) {
            ctx.save();
            ctx.shadowColor = '#ff6600';
            ctx.shadowBlur = 12;
            const llamaLargo = 12 + Math.sin(tiempo * 35) * 5 + Math.random() * 5;
            ctx.fillStyle = '#ffaa00';
            ctx.beginPath();
            ctx.moveTo(jetpackX + 1.5, jetpackY + jetpackAlto + 4);
            ctx.lineTo(jetpackX + jetpackAncho / 2, jetpackY + jetpackAlto + 4 + llamaLargo);
            ctx.lineTo(jetpackX + jetpackAncho - 1.5, jetpackY + jetpackAlto + 4);
            ctx.closePath();
            ctx.fill();

            // Núcleo blanco caliente
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(jetpackX + 2.5, jetpackY + jetpackAlto + 4);
            ctx.lineTo(jetpackX + jetpackAncho / 2, jetpackY + jetpackAlto + 4 + llamaLargo * 0.5);
            ctx.lineTo(jetpackX + jetpackAncho - 2.5, jetpackY + jetpackAlto + 4);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        } else {
            // Piloto de reposo
            ctx.fillStyle = 'rgba(0, 229, 255, 0.4)';
            ctx.fillRect(jetpackX + 3.5, jetpackY + jetpackAlto + 4, 2, 2);
        }

        // -------------------------------------------------------------
        // 2. PIERNAS ESTÁTICAS Y FIRMES
        // -------------------------------------------------------------
        const piernaAncho = 9;
        const piernaAlto = alto * 0.35;
        const piernaY = caderaY;

        const dibujarPierna = (pX, esDelantera) => {
            const tonoColor = esDelantera ? colorArmorBase : colorOscuro;

            // Malla interior elástica oscura
            ctx.fillStyle = colorChasis;
            ctx.fillRect(pX + 1, piernaY, piernaAncho - 2, piernaAlto);

            // Blindaje de muslo
            ctx.fillStyle = tonoColor;
            ctx.strokeStyle = colorOscuro;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(pX, piernaY, piernaAncho, piernaAlto * 0.45, 2);
            ctx.fill();
            ctx.stroke();

            // Rodillera reforzada
            ctx.fillStyle = colorPlacas;
            ctx.beginPath();
            ctx.arc(pX + piernaAncho / 2, piernaY + piernaAlto * 0.50, 3.5, 0, Math.PI * 2);
            ctx.fill();

            // Espinillera balística
            ctx.fillStyle = tonoColor;
            ctx.beginPath();
            ctx.roundRect(pX, piernaY + piernaAlto * 0.56, piernaAncho, piernaAlto * 0.36, 2);
            ctx.fill();
            ctx.stroke();

            // Bota táctica blindada
            ctx.fillStyle = '#17191d';
            const botaX = orientacion === 1
                ? pX + (esDelantera ? 2 : 0)
                : pX - (esDelantera ? 4 : 2);
            ctx.beginPath();
            ctx.roundRect(botaX, piernaY + piernaAlto - 4, piernaAncho + 2, 5, 1);
            ctx.fill();
        };

        const piernaTraseraX = orientacion === 1 ? centroX - 11 : centroX + 2;
        const piernaDelanteraX = orientacion === 1 ? centroX + 2 : centroX - 11;

        // Dibujar pierna trasera
        dibujarPierna(piernaTraseraX, false);

        // -------------------------------------------------------------
        // 3. BRAZO TRASERO DE APOYO (Sujeción del fusil a dos manos)
        // -------------------------------------------------------------
        ctx.save();
        ctx.translate(centroX, torsoY + 5);
        ctx.rotate(angulo);
        if (!miraDerecha) {
            ctx.scale(1, -1);
        }

        // Brazo secundario sujetando el guardamanos
        ctx.fillStyle = colorChasis;
        ctx.fillRect(-1, 2, 14, 4);
        ctx.fillStyle = colorPlacas;
        ctx.beginPath();
        ctx.arc(13, 4, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // -------------------------------------------------------------
        // 4. TORSO Y CORAZA PECTORAL
        // -------------------------------------------------------------
        const torsoX = centroX - 13;
        const torsoAncho = 26;
        const torsoAlto = alto * 0.36;

        // Traje subyacente oscuro
        ctx.fillStyle = colorChasis;
        ctx.fillRect(torsoX + 2, torsoY, torsoAncho - 4, torsoAlto);

        // Placa pectoral principal con degradado metálico continuo
        const gradPechera = ctx.createLinearGradient(torsoX, torsoY, torsoX + torsoAncho, torsoY + torsoAlto);
        gradPechera.addColorStop(0, colorBrillo);
        gradPechera.addColorStop(0.5, colorArmorBase);
        gradPechera.addColorStop(1, colorOscuro);

        ctx.fillStyle = gradPechera;
        ctx.strokeStyle = '#15191e';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(torsoX, torsoY + 4);
        ctx.lineTo(torsoX + 4, torsoY);
        ctx.lineTo(torsoX + torsoAncho - 4, torsoY);
        ctx.lineTo(torsoX + torsoAncho, torsoY + 4);
        ctx.lineTo(torsoX + torsoAncho - 2, torsoY + torsoAlto - 5);
        ctx.lineTo(torsoX + 2, torsoY + torsoAlto - 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Costura o bisel vertical sutil en el blindaje (en vez de franjas horizontales que parecen cinturón)
        ctx.strokeStyle = 'rgba(21, 25, 30, 0.4)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(centroX, torsoY + 16);
        ctx.lineTo(centroX, torsoY + torsoAlto - 5);
        ctx.stroke();

        // CINTURÓN TÁCTICO ÚNICO (Con hebilla metálica definida)
        ctx.fillStyle = '#16191f';
        ctx.fillRect(torsoX + 2, torsoY + torsoAlto - 5, torsoAncho - 4, 5);
        ctx.strokeStyle = '#0f1115';
        ctx.lineWidth = 1;
        ctx.strokeRect(torsoX + 2, torsoY + torsoAlto - 5, torsoAncho - 4, 5);

        // Hebilla metálica central
        ctx.fillStyle = '#7f8c8d';
        ctx.fillRect(centroX - 3.5, torsoY + torsoAlto - 5.5, 7, 6);
        ctx.fillStyle = '#bdc3c7';
        ctx.fillRect(centroX - 1.5, torsoY + torsoAlto - 4.5, 3, 4);

        // Reactor Pectoral / Núcleo de Energía (Glow pulsante)
        const pulsoCore = Math.sin(tiempo * 5) * 0.2 + 0.8;
        ctx.save();
        ctx.shadowColor = colorVisor;
        ctx.shadowBlur = 8 * pulsoCore;
        ctx.fillStyle = colorVisor;
        ctx.beginPath();
        ctx.arc(centroX + (orientacion === 1 ? 2 : -2), torsoY + 9, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(centroX + (orientacion === 1 ? 2 : -2), torsoY + 9, 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Dibujar pierna delantera (en primer plano)
        dibujarPierna(piernaDelanteraX, true);

        // -------------------------------------------------------------
        // 5. CABEZA Y CASCO MILITAR
        // -------------------------------------------------------------
        const cabezaX = centroX;
        const cabezaY = alto * 0.16 + bobbingY;
        const radioCasco = 13;

        // Casco principal con corte angular
        const gradCasco = ctx.createLinearGradient(cabezaX - radioCasco, cabezaY - radioCasco, cabezaX + radioCasco, cabezaY + radioCasco);
        gradCasco.addColorStop(0, colorBrillo);
        gradCasco.addColorStop(0.5, colorArmorBase);
        gradCasco.addColorStop(1, colorOscuro);

        ctx.fillStyle = gradCasco;
        ctx.strokeStyle = '#12161b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cabezaX, cabezaY, radioCasco - 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Cresta superior reforzada
        ctx.fillStyle = colorPlacas;
        ctx.fillRect(cabezaX - 3, cabezaY - radioCasco + 1, 6, 5);

        // Auricular / Filtro lateral en la nuca
        ctx.fillStyle = '#1c2128';
        const orejeraX = orientacion === 1 ? cabezaX - radioCasco + 2 : cabezaX + radioCasco - 6;
        ctx.fillRect(orejeraX, cabezaY - 2, 4, 8);

        // VISOR TÁCTICO NEÓN (Corrección de simetría horizontal perfecta)
        ctx.save();
        ctx.shadowColor = colorVisor;
        ctx.shadowBlur = 12;

        const visorAncho = 13;
        const visorAlto = 5;
        const visorX = orientacion === 1 ? cabezaX - 1 : cabezaX - visorAncho + 1;
        const visorY = cabezaY - 2;

        // Marco oscuro del visor
        ctx.fillStyle = '#0a0d11';
        ctx.strokeStyle = '#1a222d';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(visorX - 1, visorY - 1, visorAncho + 2, visorAlto + 2, 2);
        ctx.fill();
        ctx.stroke();

        // Cristal emisor neón brillante
        const gradVisor = ctx.createLinearGradient(visorX, visorY, visorX, visorY + visorAlto);
        gradVisor.addColorStop(0, '#ffffff');
        gradVisor.addColorStop(0.3, colorVisor);
        gradVisor.addColorStop(1, '#0099cc');

        ctx.fillStyle = gradVisor;
        ctx.beginPath();
        ctx.roundRect(visorX, visorY, visorAncho, visorAlto, 1.5);
        ctx.fill();

        // Reflejo blanco interior en el cristal del visor
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillRect(visorX + (orientacion === 1 ? 3 : 2), visorY + 1, visorAncho * 0.5, 1.5);
        ctx.restore();

        // -------------------------------------------------------------
        // 6. BRAZO PRINCIPAL Y FUSIL TÁCTICO (CON FLIP VERTICAL AL APUNTAR A LA IZQUIERDA)
        // -------------------------------------------------------------
        ctx.save();
        ctx.translate(centroX, torsoY + 5);
        ctx.rotate(angulo);

        // Si apunta hacia la izquierda, voltear verticalmente para que el rifle
        // NO quede boca abajo (la mira siempre arriba y el cargador abajo)
        if (!miraDerecha) {
            ctx.scale(1, -1);
        }

        // Hombro / Manga del brazo
        ctx.fillStyle = colorChasis;
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();

        // Hombrera balística reforzada
        ctx.fillStyle = colorArmorBase;
        ctx.strokeStyle = colorOscuro;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-4, -7, 12, 14, 3);
        ctx.fill();
        ctx.stroke();

        // ARMA: Fusil de Asalto Sci-Fi
        const armaRetroceso = disparando ? -5 : 0;
        const aX = 8 + armaRetroceso;
        const aY = -4;

        // Cuerpo receptor del fusil
        ctx.fillStyle = '#21262d';
        ctx.strokeStyle = '#0e1116';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(aX, aY, 28, 9, 2);
        ctx.fill();
        ctx.stroke();

        // Detalle de color de equipo en el fusil
        ctx.fillStyle = colorArmorBase;
        ctx.fillRect(aX + 4, aY + 2, 12, 2.5);

        // Mira holográfica / Riel óptico superior
        ctx.fillStyle = '#15171c';
        ctx.fillRect(aX + 8, aY - 4, 14, 4);
        ctx.fillStyle = colorVisor;
        ctx.fillRect(aX + 11, aY - 3, 8, 1.5);

        // Cañón alargado
        ctx.fillStyle = '#2c3440';
        ctx.fillRect(aX + 28, aY + 1, 10, 5);
        // Bocacha apagallamas
        ctx.fillStyle = '#15171c';
        ctx.fillRect(aX + 38, aY, 3, 7);

        // Cargador curvo / Batería de energía
        ctx.fillStyle = '#1f242d';
        ctx.fillRect(aX + 12, aY + 8, 6, 8);
        ctx.fillStyle = colorVisor;
        ctx.fillRect(aX + 14, aY + 10, 2, 4);

        // Empuñadura y mano con guantelete blindado
        ctx.fillStyle = colorPlacas;
        ctx.fillRect(aX + 3, aY + 5, 6, 6);
        ctx.fillStyle = colorArmorBase;
        ctx.beginPath();
        ctx.arc(aX + 5, aY + 4, 4, 0, Math.PI * 2);
        ctx.fill();

        // DESTELLO DE DISPARO (Muzzle Flash)
        if (disparando) {
            ctx.save();
            ctx.shadowColor = '#00f6ff';
            ctx.shadowBlur = 15;
            ctx.fillStyle = '#ffffff';
            const puntaX = aX + 41;
            const puntaY = aY + 3.5;
            ctx.beginPath();
            ctx.arc(puntaX + 4, puntaY, 5, 0, Math.PI * 2);
            ctx.fill();

            // Picos de plasma de destello
            ctx.fillStyle = colorVisor;
            ctx.beginPath();
            ctx.moveTo(puntaX, puntaY - 8);
            ctx.lineTo(puntaX + 14, puntaY);
            ctx.lineTo(puntaX, puntaY + 8);
            ctx.lineTo(puntaX + 4, puntaY);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }

        ctx.restore(); // Restaurar rotación del brazo
        ctx.restore(); // Restaurar contexto general
    }

    dibujarNombre(ctx, nombre, color) {
        if (this.muerto) return;
        ctx.save();
        ctx.fillStyle = color || 'white';
        ctx.font = 'bold 14px Consolas';
        ctx.textAlign = 'center';
        ctx.fillText(nombre, this.posicion.x + this.ancho / 2, this.posicion.y - 10);
        ctx.restore();
    }

    actualizar(dt, plataformas) {
        if (this.muerto) {
            this.tiempoReaparicion -= dt;
            if (this.tiempoReaparicion <= 0) {
                this.reaparecer(this.puntosDeReaparicion);
            }
            return;
        }

        if (this.tiempoFlashDaño > 0) {
            this.tiempoFlashDaño -= dt;
        }
        this.tiempo += dt * (1 / 60);

        const friccionBase = this.enElSuelo ? FRICCION_SUELO : FRICCION_AIRE;
        this.velocidad.x *= Math.pow(friccionBase, dt);

        if (Math.abs(this.velocidad.x) < 0.1) this.velocidad.x = 0;

        this.posicion.x += this.velocidad.x * dt;
        this.chequearColisionesHorizontales(plataformas);

        this.velocidad.y = Math.min(this.velocidad.y + GRAVEDAD * dt, VEL_CAIDA_MAX);
        const pasosY = Math.max(1, Math.ceil(Math.abs(this.velocidad.y * dt) / 15));
        const pasoDtY = dt / pasosY;
        for (let paso = 0; paso < pasosY; paso++) {
            this.posicion.y += this.velocidad.y * pasoDtY;
            this.chequearColisionesVerticales(plataformas);
            if (this.velocidad.y === 0) break;
        }

        this.aplicarLimitesDelMundo();

        this.arma.ultimoDisparo += dt;
    }

    aplicarLimitesDelMundo() {
        // Muros laterales invisibles: el jugador no puede salir del mapa
        if (this.posicion.x < 0) {
            this.posicion.x = 0;
            this.velocidad.x = 0;
            this.bloqueadoHorizontal = true;
        } else if (this.posicion.x + this.ancho > MAPA_ANCHO) {
            this.posicion.x = MAPA_ANCHO - this.ancho;
            this.velocidad.x = 0;
            this.bloqueadoHorizontal = true;
        }

        // Límite superior del mapa
        if (this.posicion.y < 0) {
            this.posicion.y = 0;
            this.velocidad.y = 0;
        }

        // Sin muerte por caída: si una entidad cae al vacío por debajo del mapa,
        // se la reposiciona sobre el suelo principal (cuyo tope está en MAPA_ALTO - 50).
        if (this.posicion.y > MAPA_ALTO + 100) {
            this.posicion.y = MAPA_ALTO - 50 - this.alto;
            this.velocidad.y = 0;
            this.enElSuelo = true;
        }
    }

    chequearColisionesHorizontales(plataformas) {
        this.bloqueadoHorizontal = false;
        for (const plataforma of plataformas) {
            if (this.posicion.y + this.alto > plataforma.posicion.y &&
                this.posicion.y < plataforma.posicion.y + plataforma.alto &&
                this.posicion.x + this.ancho > plataforma.posicion.x &&
                this.posicion.x < plataforma.posicion.x + plataforma.ancho) {
                if (this.velocidad.x > 0) {
                    this.posicion.x = plataforma.posicion.x - this.ancho;
                } else if (this.velocidad.x < 0) {
                    this.posicion.x = plataforma.posicion.x + plataforma.ancho;
                }
                this.velocidad.x = 0;
                this.bloqueadoHorizontal = true;
            }
        }
    }

    chequearColisionesVerticales(plataformas) {
        this.enElSuelo = false;
        for (const plataforma of plataformas) {
            if (this.posicion.y + this.alto > plataforma.posicion.y &&
                this.posicion.y < plataforma.posicion.y + plataforma.alto &&
                this.posicion.x + this.ancho > plataforma.posicion.x &&
                this.posicion.x < plataforma.posicion.x + plataforma.ancho) {
                if (this.velocidad.y > 0) {
                    this.posicion.y = plataforma.posicion.y - this.alto;
                    this.velocidad.y = 0;
                    this.enElSuelo = true;
                } else if (this.velocidad.y < 0) {
                    this.posicion.y = plataforma.posicion.y + plataforma.alto;
                    this.velocidad.y = 0;
                }
            }
        }
    }

    disparar(plataformas = null, daño = undefined, desviacion = 0) {
        if (this.arma.ultimoDisparo > this.arma.cadencia) {
            this.arma.ultimoDisparo = 0;
            const hombro = this.obtenerHombro();
            const angulo = Math.atan2(this.apuntado.y - hombro.y, this.apuntado.x - hombro.x) + desviacion;

            const dirX = Math.cos(angulo);
            const dirY = Math.sin(angulo);

            // Evitar que el cañón atraviese plataformas o entidades a quemarropa
            const dañoFinal = daño !== undefined ? daño : 10;
            const pasos = 8;
            const radioProyectil = 5;
            for (let s = 0; s <= pasos; s++) {
                const dist = (this.arma.longitudCanon * s) / pasos;
                const px = hombro.x + dirX * dist;
                const py = hombro.y + dirY * dist;

                if (s > 0 && plataformas) {
                    for (const plat of plataformas) {
                        if (px + radioProyectil > plat.posicion.x && px - radioProyectil < plat.posicion.x + plat.ancho &&
                            py + radioProyectil > plat.posicion.y && py - radioProyectil < plat.posicion.y + plat.alto) {
                            if (this._listaParticulas) {
                                for (let j = 0; j < 5; j++) {
                                    this._listaParticulas.push(new Particula({ x: px, y: py, radio: Math.random() * 2, color: 'white' }));
                                }
                            }
                            return;
                        }
                    }
                }

                if (this.objetivos && this.objetivos.length > 0) {
                    for (const obj of this.objetivos) {
                        if (obj && obj !== this && !obj.muerto &&
                            px + radioProyectil > obj.posicion.x && px - radioProyectil < obj.posicion.x + obj.ancho &&
                            py + radioProyectil > obj.posicion.y && py - radioProyectil < obj.posicion.y + obj.alto) {
                            if (this._listaParticulas) {
                                for (let j = 0; j < 4; j++) {
                                    this._listaParticulas.push(new Particula({ x: px, y: py, radio: Math.random() * 2 + 1, color: obj.colorBase }));
                                }
                            }
                            obj.recibirDaño(dañoFinal, this);
                            return;
                        }
                    }
                }
            }

            const velX = dirX * VEL_PROYECTIL;
            const velY = dirY * VEL_PROYECTIL;

            if (this.arma.listaProyectiles) {
                this.arma.listaProyectiles.push(new Proyectil({
                    x: hombro.x + dirX * this.arma.longitudCanon,
                    y: hombro.y + dirY * this.arma.longitudCanon,
                    velX,
                    velY,
                    color: 'yellow',
                    propietario: this,
                    daño: dañoFinal
                }));
            }
        }
    }

    recibirDaño(daño, autor) {
        if (this.muerto) return;
        this.salud -= daño;
        this.tiempoFlashDaño = 6;
        if (this.salud <= 0) {
            this.salud = 0;
            this.morir(autor);
        }
    }

    morir(asesino) {
        this.muerto = true;
        this.tiempoReaparicion = 180;

        for (let i = 0; i < 30; i++) {
            this._crearParticulaMuerte();
        }

        if (this.callbackMuerte) {
            this.callbackMuerte(asesino);
        }
    }

    _crearParticulaMuerte() {
        if (!this._listaParticulas) return;
        this._listaParticulas.push(new Particula({
            x: this.posicion.x + this.ancho / 2,
            y: this.posicion.y + this.alto / 2,
            radio: Math.random() * 3 + 1,
            color: this.colorBase
        }));
    }

    reaparecer(puntosDeReaparicion = this.puntosDeReaparicion) {
        this.muerto = false;
        this.salud = this.saludMaxima;
        const puntos = puntosDeReaparicion || this.puntosDeReaparicion;
        if (puntos && puntos.length > 0) {
            const punto = puntos[Math.floor(Math.random() * puntos.length)];
            this.posicion.x = punto.x;
            this.posicion.y = punto.y;
        }
        this.velocidad.x = 0;
        this.velocidad.y = 0;
        this.enElSuelo = true;
        this.bloqueadoHorizontal = false;
        this.tiempoFlashDaño = 0;
        this.arma.ultimoDisparo = this.arma.cadencia + 1;
    }
}