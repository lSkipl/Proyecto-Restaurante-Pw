const API_URL = "https://olive-stood-quizzical.ngrok-free.dev";

const IMAGENES_PLATOS = {
  "Pizza Napolitana": "images/pizza_napolitana.jpg",
  "Pizza Familiar": "images/pizza_familiar.jpg",
  "Hamburguesa Clásica": "images/hamburguesa.jpg",
  "Hamburguesa BBQ": "images/hamburguesa_bbq.jpg",
  "Pasta Alfredo": "images/pasta_alfredo.jpg",
  "Lasaña": "images/lasana.jpg",
  "Ensalada César": "images/ensalada_cesar.jpg",
  "Sopa del Día": "images/sopa_del_dia.jpg",
  "Salmón a la plancha": "images/salmon_plancha.jpg"
};

let catalogoPlatos = {};

document.addEventListener("DOMContentLoaded", async () => {
  const form = document.querySelector(".reserve-form");
  const inputFecha = document.getElementById("fecha");
  const selectPlato = document.getElementById("plato");
  const submitBtn = form?.querySelector('button[type="submit"]');

  configurarEventosModal();

  if (inputFecha) {
    const hoy = new Date().toISOString().split("T")[0];
    inputFecha.min = hoy;
  }

  await cargarMenuDesdeBD(selectPlato);

  // Si el cliente llegó desde el menú del inicio (reservar.html?plato=...), deja ese plato elegido
  const platoURL = new URLSearchParams(window.location.search).get("plato");
  if (platoURL && selectPlato && catalogoPlatos[platoURL]) {
    selectPlato.value = platoURL;
    actualizarResumenPlato(platoURL);
  }

  if (selectPlato) {
    selectPlato.addEventListener("change", (e) => {
      const platoSeleccionado = e.target.value;
      actualizarResumenPlato(platoSeleccionado);
    });
  }

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const nombre = document.getElementById("nombre")?.value.trim() || "";
      const apellido = document.getElementById("apellido")?.value.trim() || "";
      const identificador = document.getElementById("identificador")?.value.trim() || "";
      const telefono = document.getElementById("telefono")?.value.trim() || "";
      const fecha = document.getElementById("fecha")?.value || "";
      const hora = document.getElementById("hora")?.value || "";
      const plato = selectPlato?.value || "";
      const lugar = document.getElementById("lugar")?.value || "";

      if (!nombre || !apellido || !identificador || !telefono || !fecha || !hora || !plato || !lugar) {
        mostrarModalAviso(
          "Campos incompletos",
          "Por favor completa todos los campos obligatorios (*) antes de solicitar tu reserva."
        );
        return;
      }

      const textoOriginal = submitBtn ? submitBtn.innerHTML : "Solicitar reserva";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Verificando disponibilidad...";
      }

      try {
        const respuesta = await fetch(`${API_URL}/Reservas/Crear`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "ngrok-skip-browser-warning": "true"
          },
          body: JSON.stringify({
            nombre: nombre,
            apellido: apellido,
            identificador: identificador,
            telefono: telefono,
            fecha: fecha,
            hora: hora,
            plato: plato,
            lugar: lugar
          })
        });

        const data = await respuesta.json();

        if (respuesta.status === 409) {
          mostrarModalAviso(
            "Horario o lugar no disponible",
            `${data.detail} Por favor selecciona otra hora o mesa.`
          );
          return;
        }

        if (!respuesta.ok) {
          throw new Error(data.detail || "Error en el servidor al registrar la reserva.");
        }

        mostrarModalExito({
          cliente: `${nombre} ${apellido}`,
          lugar: lugar,
          horario: `${fecha} a las ${hora}`,
          plato: plato,
          codigo: data.codigo
        });

        form.reset();
        if (inputFecha) inputFecha.min = new Date().toISOString().split("T")[0];
        restablecerResumenPlato();

      } catch (err) {
        console.error("Error al procesar reserva:", err);
        mostrarModalAviso(
          "No se pudo completar la reserva",
          "Ocurrió un error al conectar con el servidor. Verifica que el backend esté activo e inténtalo nuevamente."
        );
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = textoOriginal;
        }
      }
    });
  }
});

/* --- Funciones del Modal --- */
function configurarEventosModal() {
  const modal = document.getElementById("reserva-modal");
  const btnCerrar = document.getElementById("modal-btn-cerrar");
  const btnCopiar = document.getElementById("btn-copiar-codigo");

  if (btnCerrar && modal) {
    btnCerrar.addEventListener("click", () => {
      modal.hidden = true;
    });

    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.hidden = true;
    });
  }

  if (btnCopiar) {
    btnCopiar.addEventListener("click", async () => {
      const codigo = document.getElementById("modal-codigo")?.textContent || "";
      if (!codigo || codigo === "--") return;
      try {
        await navigator.clipboard.writeText(codigo);
        btnCopiar.textContent = "¡Copiado!";
        setTimeout(() => {
          btnCopiar.textContent = "Copiar";
        }, 2000);
      } catch {
        btnCopiar.textContent = "Copiado";
      }
    });
  }
}

function mostrarModalExito({ cliente, lugar, horario, plato, codigo }) {
  const modal = document.getElementById("reserva-modal");
  if (!modal) return;

  const icono = document.getElementById("modal-icono");
  const titulo = document.getElementById("modal-titulo");
  const subtitulo = document.getElementById("modal-subtitulo");
  const detalles = document.getElementById("modal-detalles");
  const btnConsultar = document.getElementById("modal-btn-consultar");

  if (icono) {
    icono.textContent = "✓";
    icono.className = "modal-icon modal-icon-success";
  }
  if (titulo) titulo.textContent = "¡La reserva fue un éxito!";
  if (subtitulo) {
    subtitulo.textContent = "Tu solicitud quedó registrada y se encuentra pendiente de aprobación por el equipo.";
  }

  if (detalles) {
    detalles.hidden = false;
    detalles.style.display = "block";
  }
  if (btnConsultar) {
    btnConsultar.hidden = false;
    btnConsultar.style.display = "inline-flex";
  }

  document.getElementById("modal-cliente").textContent = cliente;
  document.getElementById("modal-lugar").textContent = lugar;
  document.getElementById("modal-horario").textContent = horario;
  document.getElementById("modal-plato").textContent = plato;
  document.getElementById("modal-codigo").textContent = codigo;

  modal.hidden = false;
}

function mostrarModalAviso(tituloTexto, mensajeTexto) {
  const modal = document.getElementById("reserva-modal");
  if (!modal) return;

  const icono = document.getElementById("modal-icono");
  const titulo = document.getElementById("modal-titulo");
  const subtitulo = document.getElementById("modal-subtitulo");
  const detalles = document.getElementById("modal-detalles");
  const btnConsultar = document.getElementById("modal-btn-consultar");

  if (icono) {
    icono.textContent = "!";
    icono.className = "modal-icon modal-icon-warning";
  }
  if (titulo) titulo.textContent = tituloTexto;
  if (subtitulo) subtitulo.textContent = mensajeTexto;

  if (detalles) {
    detalles.hidden = true;
    detalles.style.display = "none";
  }
  if (btnConsultar) {
    btnConsultar.hidden = true;
    btnConsultar.style.display = "none";
  }

  modal.hidden = false;
}

/* --- Carga de Menú y Resumen --- */
async function cargarMenuDesdeBD(selectElement) {
  if (!selectElement) return;

  try {
    const res = await fetch(`${API_URL}/Menu/`, {
      headers: { "ngrok-skip-browser-warning": "true" }
    });

    if (!res.ok) throw new Error("No se pudo obtener el menú.");

    const platos = await res.json();
    selectElement.innerHTML = `<option value="" disabled selected>Seleccionar plato</option>`;
    catalogoPlatos = {};

    platos.forEach((p) => {
      catalogoPlatos[p.nombre] = {
        precio: p.precio,
        desc: p.descripcion
      };

      const opt = document.createElement("option");
      opt.value = p.nombre;
      opt.textContent = p.nombre;
      selectElement.appendChild(opt);
    });

    restablecerResumenPlato();

  } catch (error) {
    console.error("Error cargando el menú dinámico:", error);
    selectElement.innerHTML = `<option value="" disabled selected>Error al cargar menú</option>`;
  }
}

function actualizarResumenPlato(nombrePlato) {
  const info = catalogoPlatos[nombrePlato];
  if (!info) {
    restablecerResumenPlato();
    return;
  }

  const summaryTitle = document.getElementById("summary-title");
  const summaryDesc = document.querySelector(".summary-desc");
  const summaryPrice = document.querySelector(".summary-price dd");
  const summaryImg = document.querySelector(".summary-image");

  if (summaryTitle) summaryTitle.textContent = nombrePlato;
  if (summaryDesc) summaryDesc.textContent = info.desc;
  if (summaryPrice) summaryPrice.textContent = info.precio;

  if (summaryImg) {
    const rutaImagen = IMAGENES_PLATOS[nombrePlato] || "images/plato.png";
    summaryImg.src = rutaImagen;
    summaryImg.alt = `Plato de ${nombrePlato}`;
  }
}

function restablecerResumenPlato() {
  const summaryTitle = document.getElementById("summary-title");
  const summaryDesc = document.querySelector(".summary-desc");
  const summaryPrice = document.querySelector(".summary-price dd");
  const summaryImg = document.querySelector(".summary-image");

  if (summaryTitle) summaryTitle.textContent = "Selecciona un plato";
  if (summaryDesc) summaryDesc.textContent = "Elige una opción del menú para ver su descripción y precio.";
  if (summaryPrice) summaryPrice.textContent = "--";
  if (summaryImg) {
    summaryImg.src = "images/plato.png";
    summaryImg.alt = "Plato del menú";
  }
}