import unicodedata
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from database import get_db

router = APIRouter(prefix="/Menu", tags=["Menu"])

# Misma lista de colecciones que ya reconoce el resto del proyecto (Reservas.py).
COLECCIONES_MENU = ["menu", "menus", "platos", "carta"]

# Nombres de campo aceptados al leer (compatibles con los documentos ya existentes).
CAMPOS_NOMBRE = ["Platos", "Plato", "platos", "plato", "nombre_plato", "nombre", "Nombre"]
CAMPOS_DESCRIPCION = ["Descripcion", "descripcion", "detalle"]
CAMPOS_PRECIO = ["Precio", "precio", "valor"]


class PlatoIn(BaseModel):
    nombre: str = Field(..., min_length=1, max_length=80)
    descripcion: str = Field(default="", max_length=300)
    precio: int = Field(..., gt=0, le=1000000)


# --------------------------------------------------------------------------
# Utilidades
# --------------------------------------------------------------------------
def get_coleccion_menu(db):
    """Devuelve la colección del menú; si no existe ninguna, se usará 'menus'."""
    existentes = {c.lower(): c for c in db.list_collection_names()}
    for nombre in COLECCIONES_MENU:
        if nombre in existentes:
            return db[existentes[nombre]]
    return db["menus"]


def _primer_valor(doc, campos, defecto=""):
    for campo in campos:
        valor = doc.get(campo)
        if valor:
            return valor
    return defecto


def _clave_usada(doc, campos, defecto):
    """Campo que el documento ya utiliza (el mismo que se lee primero)."""
    for campo in campos:
        if doc.get(campo):
            return campo
    return defecto


def _a_entero(valor):
    if isinstance(valor, (int, float)):
        return int(valor)
    try:
        limpio = str(valor).replace("$", "").replace(".", "").replace(",", "").strip()
        return int(float(limpio))
    except Exception:
        return 0


def _formatear_precio(numero):
    return f"${numero:,}".replace(",", ".")


def _normalizar(texto):
    sin_tildes = unicodedata.normalize("NFKD", str(texto)).encode("ASCII", "ignore").decode("utf-8")
    return " ".join(sin_tildes.lower().split())


def _serializar(doc):
    precio = _a_entero(_primer_valor(doc, CAMPOS_PRECIO, 0))
    return {
        "id": str(doc["_id"]),
        "nombre": str(_primer_valor(doc, CAMPOS_NOMBRE, "")).strip(),
        "descripcion": str(_primer_valor(doc, CAMPOS_DESCRIPCION, "")).strip(),
        "precio": _formatear_precio(precio),
        "precio_valor": precio,
    }


def _obtener_oid(id_plato):
    try:
        return ObjectId(id_plato)
    except (InvalidId, TypeError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El identificador del plato no es válido."
        )


def _claves_para(col, doc=None):
    """Campos con los que se escribe, respetando el estilo de los documentos existentes."""
    muestra = col.find_one() or {}
    claves = []
    for candidatos, defecto in (
        (CAMPOS_NOMBRE, "nombre"),
        (CAMPOS_DESCRIPCION, "descripcion"),
        (CAMPOS_PRECIO, "precio"),
    ):
        clave = _clave_usada(doc, candidatos, None) if doc else None
        claves.append(clave or _clave_usada(muestra, candidatos, defecto))
    return tuple(claves)


def _limpiar(datos):
    nombre = datos.nombre.strip()
    if not nombre:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="El nombre del plato no puede estar vacío."
        )
    return nombre, datos.descripcion.strip()


def _verificar_nombre_libre(col, nombre, excluir_id=None):
    buscado = _normalizar(nombre)
    for doc in col.find():
        if excluir_id is not None and doc["_id"] == excluir_id:
            continue
        if _normalizar(_primer_valor(doc, CAMPOS_NOMBRE, "")) == buscado:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ya existe un plato llamado '{nombre}' en el menú."
            )


def _error_servidor(accion, e):
    return HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail=f"Error al {accion} en MongoDB: {str(e)}"
    )


# --------------------------------------------------------------------------
# 1. Leer: lista completa (la usan el inicio, el formulario de reserva y el panel)
# --------------------------------------------------------------------------
@router.get("/")
def obtener_menu():
    db = get_db()
    try:
        col = get_coleccion_menu(db)
        resultado = []
        for doc in col.find():
            plato = _serializar(doc)
            if plato["nombre"]:
                resultado.append(plato)
        return resultado
    except Exception as e:
        raise _error_servidor("obtener el menú", e)


# --------------------------------------------------------------------------
# 2. Leer: un plato
# --------------------------------------------------------------------------
@router.get("/{id_plato}")
def obtener_plato(id_plato: str):
    db = get_db()
    oid = _obtener_oid(id_plato)
    try:
        doc = get_coleccion_menu(db).find_one({"_id": oid})
        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Plato no encontrado."
            )
        return _serializar(doc)
    except HTTPException:
        raise
    except Exception as e:
        raise _error_servidor("obtener el plato", e)


# --------------------------------------------------------------------------
# 3. Crear
# --------------------------------------------------------------------------
@router.post("/", status_code=status.HTTP_201_CREATED)
def crear_plato(datos: PlatoIn):
    db = get_db()
    try:
        col = get_coleccion_menu(db)
        nombre, descripcion = _limpiar(datos)
        _verificar_nombre_libre(col, nombre)

        k_nombre, k_desc, k_precio = _claves_para(col)
        resultado = col.insert_one({
            k_nombre: nombre,
            k_desc: descripcion,
            k_precio: datos.precio,
        })
        creado = col.find_one({"_id": resultado.inserted_id})
        return {"mensaje": "Plato creado correctamente.", "plato": _serializar(creado)}
    except HTTPException:
        raise
    except Exception as e:
        raise _error_servidor("crear el plato", e)


# --------------------------------------------------------------------------
# 4. Actualizar
# --------------------------------------------------------------------------
@router.put("/{id_plato}")
def actualizar_plato(id_plato: str, datos: PlatoIn):
    db = get_db()
    oid = _obtener_oid(id_plato)
    try:
        col = get_coleccion_menu(db)
        actual = col.find_one({"_id": oid})
        if not actual:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Plato no encontrado."
            )

        nombre, descripcion = _limpiar(datos)
        _verificar_nombre_libre(col, nombre, excluir_id=oid)

        k_nombre, k_desc, k_precio = _claves_para(col, actual)
        col.update_one(
            {"_id": oid},
            {"$set": {k_nombre: nombre, k_desc: descripcion, k_precio: datos.precio}}
        )
        return {
            "mensaje": "Plato actualizado correctamente.",
            "plato": _serializar(col.find_one({"_id": oid})),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise _error_servidor("actualizar el plato", e)


# --------------------------------------------------------------------------
# 5. Eliminar
# --------------------------------------------------------------------------
@router.delete("/{id_plato}")
def eliminar_plato(id_plato: str):
    db = get_db()
    oid = _obtener_oid(id_plato)
    try:
        resultado = get_coleccion_menu(db).delete_one({"_id": oid})
        if resultado.deleted_count == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Plato no encontrado."
            )
        return {"mensaje": "Plato eliminado del menú correctamente."}
    except HTTPException:
        raise
    except Exception as e:
        raise _error_servidor("eliminar el plato", e)
