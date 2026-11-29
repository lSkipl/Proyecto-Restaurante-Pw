const API_URL = "https://olive-stood-quizzical.ngrok-free.dev";

/* ------------------------------------------------------------------
   Ventana emergente propia (reemplaza a los alert() del navegador)
------------------------------------------------------------------- */
const ESTILOS_AVISO = `
.aviso-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgba(17, 24, 21, 0.55);
  backdrop-filter: blur(3px);
}
.aviso-backdrop[hidden] { display: none; }
.aviso-card {
  width: 100%;
  max-width: 28rem;
  padding: 1.75rem;
  background: #ffffff;
  border: 1px solid #e6e6e2;
  border-radius: 14px;
  box-shadow: 0 20px 40px -15px rgba(0, 0, 0, 0.25);
  text-align: center;
}
.aviso-icono {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  margin: 0 auto 1rem;
  border-radius: 50%;
  font-size: 1.35rem;
  font-weight: 700;
}
.aviso-icono.aviso-success { background: #e6f4ea; color: #137333; }
.aviso-icono.aviso-warning { background: #fef7e0; color: #b06000; }
.aviso-icono.aviso-error { background: #fce8e6; color: #c5221f; }
.aviso-titulo { font-size: 1.25rem; font-weight: 700; color: #111; }
.aviso-mensaje { margin-top: 0.5rem; font-size: 0.9rem; line-height: 1.5; color: #6b7280; }
.aviso-acciones { display: flex; justify-content: center; margin-top: 1.5rem; }
.aviso-boton {
  padding: 0.7rem 1.6rem;
  border: 0;
  border-radius: 8px;
  background: #183a2b;
  color: #ffffff;
  font: inherit;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
}
.aviso-boton:hover { background: #122c21; }
.aviso-boton:focus-visible { outline: 2px solid #183a2b; outline-offset: 3px; }
`;

const ICONOS_AVISO = { success: "✓", warning: "!", error: "✕", info: "i" };

function asegurarModalAviso() {
  let modal = document.getElementById("aviso-modal");
  if (modal) return modal;

  if (!document.getElementById("aviso-estilos")) {
    const estilos = document.createElement("style");
    estilos.id = "aviso-estilos";
    estilos.textContent = ESTILOS_AVISO;
    document.head.appendChild(estilos);
  }

  modal = document.createElement("div");
  modal.id = "aviso-modal";
  modal.className = "aviso-backdrop";
  modal.hidden = true;
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "aviso-titulo");
  modal.innerHTML = `
    <div class="aviso-card">
      <div id="aviso-icono" class="aviso-icono" aria-hidden="true"></div>
      <h2 id="aviso-titulo" class="aviso-titulo"></h2>
      <p id="aviso-mensaje" class="aviso-mensaje"></p>
      <div class="aviso-acciones">
        <button type="button" id="aviso-aceptar" class="aviso-boton">Aceptar</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  return modal;
}

// Muestra la ventana y devuelve una promesa que se cumple al cerrarla.
function mostrarAviso(titulo, mensaje, tipo = "info") {
  const modal = asegurarModalAviso();
  const icono = document.getElementById("aviso-icono");
  const boton = document.getElementById("aviso-aceptar");

  icono.textContent = ICONOS_AVISO[tipo] || ICONOS_AVISO.info;
  icono.className = `aviso-icono aviso-${tipo}`;
  document.getElementById("aviso-titulo").textContent = titulo;
  document.getElementById("aviso-mensaje").textContent = mensaje;

  return new Promise((resolve) => {
    const anterior = document.activeElement;

    const cerrar = () => {
      modal.hidden = true;
      boton.removeEventListener("click", cerrar);
      modal.removeEventListener("click", alClicFondo);
      document.removeEventListener("keydown", alTeclear);
      if (anterior && typeof anterior.focus === "function") anterior.focus();
      resolve();
    };
    const alClicFondo = (e) => { if (e.target === modal) cerrar(); };
    const alTeclear = (e) => { if (e.key === "Escape") cerrar(); };

    boton.addEventListener("click", cerrar);
    modal.addEventListener("click", alClicFondo);
    document.addEventListener("keydown", alTeclear);

    modal.hidden = false;
    boton.focus();
  });
}

function escaparHtml(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function construirAvisoError(status, data) {
  const detalle = data && typeof data.detail === "string" ? data.detail : "";

  if (status === 404) {
    return { titulo: "No encontramos tu reserva", mensaje: detalle || "No se encontraron reservas con esos datos.", tipo: "warning" };
  }
  if (status === 403) {
    return { titulo: "El identificador no coincide", mensaje: detalle || "El identificador ingresado no corresponde al titular de esa reserva.", tipo: "warning" };
  }
  return { titulo: "No se pudo consultar", mensaje: detalle || "Ocurrió un problema al consultar tu reserva. Inténtalo nuevamente.", tipo: "error" };
}

/* ------------------------------------------------------------------
   Consulta de reservas
------------------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", () => {
  if (window.lucide) {
    lucide.createIcons();
  }

  const form = document.getElementById("form-consultar");
  const btnConsultar = document.getElementById("btn-consultar");
  const contenedorResultados = document.getElementById("contenedor-resultados");

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const codigo = document.getElementById("codigo").value.trim();
      const inputIdentificador = document.getElementById("identificador");
      const identificador = inputIdentificador.value.trim();

      if (!identificador) {
        await mostrarAviso(
          "Falta el identificador",
          "Ingresa tu identificador del cliente (RUT) para consultar tu reserva.",
          "warning"
        );
        inputIdentificador.focus();
        return;
      }

      btnConsultar.disabled = true;
      btnConsultar.textContent = "Consultando...";
      contenedorResultados.innerHTML = "";

      let aviso = null;

      try {
        const respuesta = await fetch(`${API_URL}/Reservas/Consultar`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "ngrok-skip-browser-warning": "true"
          },
          body: JSON.stringify({
            codigo: codigo ? codigo : null,
            identificador: identificador
          })
        });

        const data = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok) {
          aviso = construirAvisoError(respuesta.status, data);
        } else {
          const lista = Array.isArray(data) ? data : [data];

          // Dibuja una tarjeta por cada reserva encontrada
          lista.forEach(reserva => {
            const card = crearTarjetaReserva(reserva);
            contenedorResultados.appendChild(card);
          });

          if (window.lucide) {
            lucide.createIcons();
          }

          contenedorResultados.scrollIntoView({ behavior: "smooth" });
        }
      } catch (error) {
        console.error("Error al consultar reservas:", error);
        aviso = {
          titulo: "Sin conexión con el servidor",
          mensaje: "No pudimos consultar tu reserva. Comprueba que el backend esté activo e inténtalo nuevamente.",
          tipo: "error"
        };
      } finally {
        btnConsultar.disabled = false;
        btnConsultar.innerHTML = `Consultar reserva <i data-lucide="search" class="icon-sm"></i>`;
        if (window.lucide) {
          lucide.createIcons();
        }
      }

      if (aviso) {
        await mostrarAviso(aviso.titulo, aviso.mensaje, aviso.tipo);
      }
    });
  }
});

// Función constructora para cada tarjeta de reserva encontrada
function crearTarjetaReserva(reserva) {
  const card = document.createElement("section");
  card.className = "card result-card";

  // Determinar clases y colores de badge
  const st = (reserva.estado || "").toLowerCase();
  let badgeClase = "status-pendiente";
  if (st.includes("aprobada") || st.includes("confirmada")) {
    badgeClase = "status-aprobada";
  } else if (st.includes("rechazada") || st.includes("cancelada")) {
    badgeClase = "status-rechazada";
  }

  // Comprobar estado del pago
  const esPagado = (reserva.estado_pago || "").toLowerCase().includes("pagado");
  const pagoClase = esPagado ? "pill-payment pagado" : "pill-payment";
  const textoBotonPago = esPagado ? "Pago completado" : "Registrar pago simulado";

  const precioFinal = (reserva.total && reserva.total !== "$0" && reserva.total !== "0")
    ? reserva.total
    : "$9.990";

  card.innerHTML = `
    <div class="result-header">
      <div>
        <span class="res-tag" style="font-family: monospace; font-size: 0.85rem; word-break: break-all;">
          CÓDIGO: ${escaparHtml(reserva.codigo)}
        </span>
        <h2 class="res-title">Tu reserva</h2>
      </div>
      <div>
        <span class="badge-status ${badgeClase}">
          <span class="dot">●</span> <span>${escaparHtml(reserva.estado)}</span>
        </span>
      </div>
    </div>

    <div class="result-grid">
      <div class="result-item">
        <i data-lucide="calendar" class="result-icon"></i>
        <div>
          <span class="item-label">Fecha</span>
          <strong class="item-value">${escaparHtml(reserva.fecha)}</strong>
        </div>
      </div>

      <div class="result-item">
        <i data-lucide="clock" class="result-icon"></i>
        <div>
          <span class="item-label">Hora</span>
          <strong class="item-value">${escaparHtml(reserva.hora)}</strong>
        </div>
      </div>

      <div class="result-item">
        <i data-lucide="utensils" class="result-icon"></i>
        <div>
          <span class="item-label">Plato</span>
          <strong class="item-value">${escaparHtml(reserva.plato)}</strong>
        </div>
      </div>

      <div class="result-item">
        <i data-lucide="home" class="result-icon"></i>
        <div>
          <span class="item-label">Lugar</span>
          <strong class="item-value">${escaparHtml(reserva.lugar)}</strong>
        </div>
      </div>
    </div>

    <div class="result-footer">
      <div class="payment-status-wrapper">
        <span class="item-label" style="display:inline-block; margin-right: 0.5rem;">Estado del pago</span>
        <span class="pill-pago-dinamico ${pagoClase}">
          <span class="dot">●</span> <span class="texto-pago">${escaparHtml(reserva.estado_pago)}</span>
        </span>
      </div>

      <div class="payment-action-wrapper">
        <span class="res-price">${escaparHtml(precioFinal)}</span>
        <button type="button" class="btn-pay btn-pago-dinamico" ${esPagado ? "disabled" : ""}>
          ${textoBotonPago}
        </button>
      </div>
    </div>
  `;

  // Listener para el pago simulado de esta tarjeta en específico
  const btnPagar = card.querySelector(".btn-pago-dinamico");
  const pillPago = card.querySelector(".pill-pago-dinamico");
  const textoPago = card.querySelector(".texto-pago");

  btnPagar.addEventListener("click", async () => {
    btnPagar.disabled = true;
    btnPagar.textContent = "Procesando...";

    let aviso;

    try {
      const res = await fetch(`${API_URL}/Reservas/RegistrarPago`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true"
        },
        body: JSON.stringify({ codigo: reserva.codigo })
      });

      if (res.ok) {
        pillPago.className = "pill-pago-dinamico pill-payment pagado";
        textoPago.textContent = "Pagado";
        btnPagar.textContent = "Pago completado";
        aviso = {
          titulo: "Pago registrado",
          mensaje: `El pago simulado de la reserva ${reserva.codigo} se registró correctamente.`,
          tipo: "success"
        };
      } else {
        btnPagar.disabled = false;
        btnPagar.textContent = "Registrar pago simulado";
        aviso = {
          titulo: "No se pudo procesar el pago",
          mensaje: "El servidor no aceptó el pago. Inténtalo nuevamente en unos minutos.",
          tipo: "error"
        };
      }
    } catch (e) {
      console.error(e);
      btnPagar.disabled = false;
      btnPagar.textContent = "Registrar pago simulado";
      aviso = {
        titulo: "Sin conexión con el servidor",
        mensaje: "No pudimos registrar el pago. Comprueba que el backend esté activo.",
        tipo: "error"
      };
    }

    await mostrarAviso(aviso.titulo, aviso.mensaje, aviso.tipo);
  });

  return card;
}
