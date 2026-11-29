const API_URL = "https://olive-stood-quizzical.ngrok-free.dev";

const DIAS_SEMANA = [
  { key: "Lunes", label: "Lunes" },
  { key: "Martes", label: "Martes" },
  { key: "Miércoles", label: "Miércoles" },
  { key: "Jueves", label: "Jueves" },
  { key: "Viernes", label: "Viernes" },
  { key: "Sábado", label: "Sábado" },
  { key: "Domingo", label: "Domingo" }
];

let turnosActuales = [];
let listaTrabajadores = [];

document.addEventListener("DOMContentLoaded", async () => {
  const rawSesion = sessionStorage.getItem("usuario") 
                 || sessionStorage.getItem("usuario_sesion")
                 || localStorage.getItem("usuario")
                 || localStorage.getItem("usuario_sesion");

  if (!rawSesion || rawSesion === "undefined" || rawSesion === "null") {
    window.location.href = "login.html";
    return;
  }

  let sesion = {};
  try {
    sesion = JSON.parse(rawSesion);
  } catch (e) {
    window.location.href = "login.html";
    return;
  }

  const usuario = sesion.usuario ? sesion.usuario : sesion;
  const cargo = (usuario.Cargo || usuario.cargo || "").toLowerCase();
  const esAdmin = cargo.includes("admin");

  configurarBotonCerrar(usuario);

  // Vincular botón 'Guardar cambios'
  const btnGuardar = document.getElementById("save-btn") 
                  || Array.from(document.querySelectorAll("button, a, span")).find(el => el.textContent.trim().toLowerCase().includes("guardar cambios"));

  const btnAbrirModalTrabajador = document.getElementById("btn-abrir-modal-trabajador");

  if (!esAdmin) {
    const linkReservas = document.getElementById("linkReservas");
    if (linkReservas) linkReservas.style.display = "none";

    if (btnGuardar) btnGuardar.style.display = "none";
    if (btnAbrirModalTrabajador) btnAbrirModalTrabajador.style.display = "none";
  } else {
    if (btnGuardar) {
      btnGuardar.onclick = (e) => {
        e.preventDefault();
        guardarHorarios();
      };
    }
    configurarModalTrabajador(usuario, esAdmin);
  }

  await cargarTrabajadores(usuario, esAdmin);
});

// Configuración del botón de cierre de sesión
function configurarBotonCerrar(usuario) {
  const btnCerrar = document.getElementById("btnCerrarSesion");
  if (btnCerrar) {
    const nombreMostrar = usuario.Nombre_Completo || usuario.Nombre || "Usuario";
    btnCerrar.textContent = `Cerrar sesión (${nombreMostrar})`;
    btnCerrar.onclick = (e) => {
      e.preventDefault();
      sessionStorage.clear();
      localStorage.clear();
      window.location.href = "login.html";
    };
  }
}

/* --- Gestión del Modal: Agregar / Vincular / Modificar Trabajador --- */
function configurarModalTrabajador(usuarioLogueado, esAdmin) {
  const modal = document.getElementById("modal-trabajador");
  const btnAbrir = document.getElementById("btn-abrir-modal-trabajador");
  const btnCerrar = document.getElementById("btn-cerrar-modal-trabajador");
  const btnCancelar = document.getElementById("btn-cancelar-modal-trabajador");
  const form = document.getElementById("form-nuevo-trabajador");
  const inputRut = document.getElementById("trab-rut");
  const btnVerificarRut = document.getElementById("btn-verificar-rut");

  if (!modal || !btnAbrir || !form) return;

  const abrirModal = () => {
    form.reset();
    limpiarAvisoRut();
    const tituloModal = document.querySelector("#modal-trabajador h2, #modal-trabajador h3");
    if (tituloModal) tituloModal.textContent = "Agregar trabajador";

    const btnSubmit = document.getElementById("btn-guardar-trabajador");
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = "Guardar trabajador";
    }
    modal.hidden = false;
    modal.style.display = "flex";
    if (inputRut) inputRut.focus();
  };

  const cerrarModal = () => {
    modal.hidden = true;
    modal.style.display = "none";
  };

  btnAbrir.addEventListener("click", abrirModal);
  if (btnCerrar) btnCerrar.addEventListener("click", cerrarModal);
  if (btnCancelar) btnCancelar.addEventListener("click", cerrarModal);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) cerrarModal();
  });

  // Verificación de RUT (manual con el botón o automática al salir del input)
  if (btnVerificarRut && inputRut) {
    btnVerificarRut.addEventListener("click", () => verificarRutEnBD(inputRut.value));
    inputRut.addEventListener("blur", () => {
      if (inputRut.value.trim().length >= 7) {
        verificarRutEnBD(inputRut.value);
      }
    });
  }

  // Envío del formulario para registrar, vincular o actualizar trabajador
  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const rut = document.getElementById("trab-rut")?.value.trim() || "";
    const nombre = document.getElementById("trab-nombre")?.value.trim() || "";
    const apellido = document.getElementById("trab-apellido")?.value.trim() || "";
    const contacto = document.getElementById("trab-contacto")?.value.trim() || "";
    const cargo = document.getElementById("trab-cargo")?.value || "";
    const correo = document.getElementById("trab-correo")?.value.trim() || "";
    const clave = document.getElementById("trab-clave")?.value.trim() || "";

    if (!rut || !nombre || !apellido || !contacto || !cargo || !correo || !clave) {
      mostrarAvisoRut("Por favor completa todos los campos obligatorios (*).", "error");
      return;
    }

    const btnSubmit = document.getElementById("btn-guardar-trabajador");
    const textoOriginal = btnSubmit ? btnSubmit.textContent : "Guardar trabajador";
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.textContent = "Guardando...";
    }

    try {
      const res = await fetch(`${API_URL}/Trabajadores/Crear`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true"
        },
        body: JSON.stringify({
          rut,
          nombre,
          apellido,
          contacto,
          correo,
          clave,
          cargo
        })
      });

      const data = await res.json();

      if (!res.ok) {
        mostrarAvisoRut(data.detail || "No se pudo registrar el trabajador.", "error");
        return;
      }

      cerrarModal();
      mostrarToast(data.mensaje || "Trabajador registrado con éxito.", "success");

      // Recargar selector y dejar seleccionado al trabajador recién agregado/editado
      await cargarTrabajadores(usuarioLogueado, esAdmin, data.id_usuario);

    } catch (err) {
      console.error("Error creando/actualizando trabajador:", err);
      mostrarAvisoRut("Error de conexión con el servidor al guardar.", "error");
    } finally {
      if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.textContent = textoOriginal;
      }
    }
  });
}

async function verificarRutEnBD(rutRaw) {
  const rut = (rutRaw || "").trim();
  if (!rut) {
    mostrarAvisoRut("Ingresa un RUT válido para verificar.", "warning");
    return;
  }

  const btnSubmit = document.getElementById("btn-guardar-trabajador");
  const tituloModal = document.querySelector("#modal-trabajador h2, #modal-trabajador h3");

  try {
    const res = await fetch(`${API_URL}/Trabajadores/BuscarRut/${encodeURIComponent(rut)}`, {
      headers: { "ngrok-skip-browser-warning": "true" }
    });

    if (!res.ok) return;
    const info = await res.json();

    // CASO 1: RUT totalmente nuevo
    if (!info.existe) {
      if (tituloModal) tituloModal.textContent = "Agregar trabajador";
      if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.textContent = "Guardar trabajador";
      }
      mostrarAvisoRut("RUT nuevo: se creará un trabajador desde cero en la base de datos.", "info");
      return;
    }

    // Autocompletar datos base (sirve tanto para cliente como para trabajador existente)
    const inputNombre = document.getElementById("trab-nombre");
    const inputApellido = document.getElementById("trab-apellido");
    const inputContacto = document.getElementById("trab-contacto");
    const selectCargo = document.getElementById("trab-cargo");
    const inputCorreo = document.getElementById("trab-correo");
    const inputClave = document.getElementById("trab-clave");

    if (inputNombre) inputNombre.value = info.nombre || "";
    if (inputApellido) inputApellido.value = info.apellido || "";
    if (inputContacto) inputContacto.value = info.contacto || "";

    // CASO 2: Ya es un trabajador -> Modo Edición
    if (info.es_trabajador) {
      if (selectCargo && info.cargo) {
        const normalizar = (s) =>
          String(s || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim()
            .toLowerCase();

        const cargoBuscado = normalizar(info.cargo);
        const opcionMatch = Array.from(selectCargo.options).find(
          (opt) => normalizar(opt.value) === cargoBuscado || normalizar(opt.textContent) === cargoBuscado
        );
        if (opcionMatch) {
          selectCargo.value = opcionMatch.value;
        }
      }

      if (inputCorreo) inputCorreo.value = info.correo || "";
      if (inputClave && !inputClave.value) inputClave.value = "alamos123";

      if (tituloModal) tituloModal.textContent = "Modificar trabajador";
      if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.textContent = "Actualizar trabajador";
      }

      mostrarAvisoRut(
        `Trabajador encontrado (${info.nombre} ${info.apellido}). Puedes editar sus datos, cargo o correo y guardar los cambios.`,
        "warning"
      );
      return;
    }

    // CASO 3: Existe solo como cliente -> Vincular sin duplicar
    if (tituloModal) tituloModal.textContent = "Vincular trabajador";
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = "Guardar trabajador";
    }
    mostrarAvisoRut(
      `Cliente encontrado (${info.nombre} ${info.apellido}). Al guardar se vinculará su perfil laboral sin duplicar su registro.`,
      "success"
    );
  } catch (err) {
    console.error("Error verificando RUT:", err);
  }
}

function mostrarAvisoRut(mensaje, tipo) {
  const box = document.getElementById("aviso-rut-existente");
  if (!box) return;

  const estilos = {
    success: "background: #e6f4ea; color: #137333; border: 1px solid #ceead6;",
    error: "background: #fce8e6; color: #c5221f; border: 1px solid #fad2cf;",
    warning: "background: #fef7e0; color: #b06000; border: 1px solid #feefc3;",
    info: "background: #eef3f0; color: #1f3d33; border: 1px solid #cfdcd5;"
  };

  box.style.cssText = `display: block; margin-bottom: 1rem; padding: 0.75rem; border-radius: 8px; font-size: 0.8rem; line-height: 1.4; ${estilos[tipo] || estilos.info}`;
  box.textContent = mensaje;
}

function limpiarAvisoRut() {
  const box = document.getElementById("aviso-rut-existente");
  if (box) {
    box.style.display = "none";
    box.textContent = "";
  }
}

function mostrarToast(mensaje, tipo = "success") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  const bg = tipo === "error" ? "#c5221f" : "#1f3d33";
  toast.style.cssText = `background: ${bg}; color: #fff; padding: 0.85rem 1.25rem; border-radius: 8px; font-size: 0.875rem; font-weight: 500; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.2); margin-top: 0.5rem;`;
  toast.textContent = mensaje;
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 4000);
}

/* --- Carga del selector de trabajadores --- */
async function cargarTrabajadores(usuarioLogueado, esAdmin, idSeleccionar = null) {
  const select = document.getElementById("worker") || document.querySelector("select");
  if (!select) return;

  try {
    select.innerHTML = '<option value="" disabled selected>Cargando trabajadores...</option>';

    const res = await fetch(`${API_URL}/Horarios/Trabajadores`, {
      headers: { "ngrok-skip-browser-warning": "true" }
    });

    if (!res.ok) throw new Error("Error al obtener lista de trabajadores");

    listaTrabajadores = await res.json();
    select.innerHTML = "";

    if (esAdmin) {
      listaTrabajadores.forEach(t => {
        const opt = document.createElement("option");
        opt.value = t.Id_Usuario || t.id;
        opt.textContent = `${t.Nombre_Completo || t.Nombre || t.nombre} (${t.Cargo || t.cargo || 'Personal'})`;
        select.appendChild(opt);
      });

      if (listaTrabajadores.length > 0) {
        const idActivo = idSeleccionar || listaTrabajadores[0].Id_Usuario || listaTrabajadores[0].id;
        select.value = idActivo;
        await cargarHorarios(idActivo, esAdmin);
      } else {
        select.innerHTML = '<option value="" disabled selected>No hay trabajadores activos</option>';
      }

      select.onchange = (e) => cargarHorarios(e.target.value, esAdmin);
    } else {
      const miId = usuarioLogueado.Id_Usuario || usuarioLogueado.id;
      const opt = document.createElement("option");
      opt.value = miId;
      opt.textContent = `${usuarioLogueado.Nombre_Completo || usuarioLogueado.Nombre || "Usuario"} (${usuarioLogueado.Cargo || usuarioLogueado.cargo || 'Personal'})`;
      select.appendChild(opt);

      select.value = miId;
      select.disabled = true;
      await cargarHorarios(miId, esAdmin);
    }
  } catch (err) {
    console.error("Error cargando trabajadores:", err);
    select.innerHTML = '<option value="" disabled selected>Error al cargar trabajadores</option>';
  }
}

// Obtener horarios desde MongoDB y manejar listas u objetos
async function cargarHorarios(idTrabajador, esAdmin) {
  const contenedor = document.getElementById("days");
  if (!contenedor) return;

  try {
    const res = await fetch(`${API_URL}/Horarios/Obtener/${idTrabajador}`, {
      headers: { "ngrok-skip-browser-warning": "true" }
    });

    if (!res.ok) {
      turnosActuales = [];
    } else {
      const data = await res.json();
      if (Array.isArray(data)) {
        turnosActuales = data;
      } else if (data && Array.isArray(data.Horarios)) {
        turnosActuales = data.Horarios;
      } else if (data && Array.isArray(data.horarios)) {
        turnosActuales = data.horarios;
      } else {
        turnosActuales = [];
      }
    }

    renderizarTarjetas(contenedor, turnosActuales, esAdmin);
  } catch (err) {
    console.error("Error al obtener horarios:", err);
    turnosActuales = [];
    renderizarTarjetas(contenedor, [], esAdmin);
  }
}

// Renderizar las tarjetas de la semana
function renderizarTarjetas(contenedor, horarios, esAdmin) {
  contenedor.innerHTML = "";
  const listaHorarios = Array.isArray(horarios) ? horarios : [];

  DIAS_SEMANA.forEach(diaInfo => {
    const turno = listaHorarios.find(h => h.dia && h.dia.toLowerCase() === diaInfo.key.toLowerCase());
    const tarjeta = document.createElement("div");
    tarjeta.className = "card card-dia";
    tarjeta.dataset.dia = diaInfo.key;
    tarjeta.style.cssText = "background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 1rem; display: flex; flex-direction: column; justify-content: space-between;";

    if (turno) {
      tarjeta.innerHTML = `
        <div style="border-bottom: 1px solid #eee; padding-bottom: 0.5rem; margin-bottom: 0.75rem;">
          <h4 style="margin: 0; font-size: 1rem; color: #111;">${diaInfo.label}</h4>
        </div>
        <div style="display: flex; flex-direction: column; gap: 0.5rem;">
          <label style="font-size: 0.75rem; color: #666; font-weight: 600;">Hora de inicio</label>
          <input type="time" class="input-hora-inicio" value="${turno.hora_inicio || '12:30'}" ${!esAdmin ? "disabled" : ""} style="padding: 0.4rem; border: 1px solid #ccc; border-radius: 4px; width: 100%;">
          
          <label style="font-size: 0.75rem; color: #666; font-weight: 600;">Hora de término</label>
          <input type="time" class="input-hora-termino" value="${turno.hora_termino || '21:30'}" ${!esAdmin ? "disabled" : ""} style="padding: 0.4rem; border: 1px solid #ccc; border-radius: 4px; width: 100%;">
          
          ${esAdmin ? `
            <div style="margin-top: 0.75rem; text-align: right;">
              <button type="button" title="Eliminar turno" style="border: none; background: none; cursor: pointer; font-size: 1.1rem;" onclick="eliminarTurno('${diaInfo.key}')">🗑️</button>
            </div>
          ` : ""}
        </div>
      `;
    } else {
      tarjeta.innerHTML = `
        <div style="border-bottom: 1px solid #eee; padding-bottom: 0.5rem; margin-bottom: 0.75rem;">
          <h4 style="margin: 0; font-size: 1rem; color: #111;">${diaInfo.label}</h4>
        </div>
        <div style="text-align: center; padding: 1.5rem 0;">
          <p style="color: #888; font-size: 0.85rem; margin-bottom: 0.75rem;">Sin turno asignado</p>
          ${esAdmin ? `
            <button type="button" style="border: none; background: none; color: #1f3d33; font-weight: 600; cursor: pointer; font-size: 0.85rem;" onclick="asignarTurnoNuevo('${diaInfo.key}')">+ Asignar turno</button>
          ` : ""}
        </div>
      `;
    }

    contenedor.appendChild(tarjeta);
  });
}

// Capturar los valores actuales de los inputs
function capturarHorariosDesdeDOM() {
  const tarjetas = document.querySelectorAll("#days .card-dia");
  const resultado = [];

  tarjetas.forEach(tarjeta => {
    const dia = tarjeta.dataset.dia;
    const inputInicio = tarjeta.querySelector(".input-hora-inicio");
    const inputTermino = tarjeta.querySelector(".input-hora-termino");

    if (inputInicio && inputTermino) {
      resultado.push({
        dia: dia,
        hora_inicio: inputInicio.value,
        hora_termino: inputTermino.value
      });
    }
  });

  return resultado;
}

// Asignar turno nuevo
window.asignarTurnoNuevo = function(dia) {
  turnosActuales = capturarHorariosDesdeDOM();
  turnosActuales.push({ dia: dia, hora_inicio: "12:30", hora_termino: "21:30" });
  renderizarTarjetas(document.getElementById("days"), turnosActuales, true);
};

// Eliminar turno
window.eliminarTurno = function(dia) {
  turnosActuales = capturarHorariosDesdeDOM();
  turnosActuales = turnosActuales.filter(h => h.dia.toLowerCase() !== dia.toLowerCase());
  renderizarTarjetas(document.getElementById("days"), turnosActuales, true);
};

// Guardar turnos en el backend
async function guardarHorarios() {
  const select = document.getElementById("worker") || document.querySelector("select");
  if (!select || !select.value) {
    mostrarToast("Por favor selecciona un trabajador primero.", "error");
    return;
  }

  const idTrabajador = select.value;
  const horariosAGuardar = capturarHorariosDesdeDOM();

  try {
    const res = await fetch(`${API_URL}/Horarios/Guardar`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true"
      },
      body: JSON.stringify({
        id_usuario: idTrabajador,
        horarios: horariosAGuardar
      })
    });

    const data = await res.json();

    if (res.ok) {
      mostrarToast("Turnos guardados exitosamente en MongoDB.", "success");
      turnosActuales = horariosAGuardar;
    } else {
      mostrarToast(`Error al guardar: ${data.detail || "No se pudo actualizar."}`, "error");
    }
  } catch (e) {
    console.error("Error al guardar turnos:", e);
    mostrarToast("Error de conexión al guardar los turnos.", "error");
  }
}