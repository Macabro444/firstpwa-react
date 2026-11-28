import { useCallback, useEffect, useRef, useState } from 'react'
import { FIREBASE_URL } from './lib/config.js'
import { guardarDato, leerTodos, borrarDato, limpiarAlmacen, urlFirebase, sincronizarCola } from './lib/db.js'
import { camaraDisponible, encenderCamara, apagarCamara, capturarFoto, fotoDesdeArchivo } from './lib/camara.js'
import { estadoNotificaciones, pedirPermisoNotificaciones, notificar, vibrar } from './lib/notificaciones.js'

function generarId() {
  return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

function leerRuta() {
  const ruta = location.hash.replace('#', '') || '/'
  return ['/', '/nueva', '/acerca'].includes(ruta) ? ruta : '/'
}

function registrarSyncEnSegundoPlano() {
  if (!('serviceWorker' in navigator)) return Promise.resolve()
  return navigator.serviceWorker.ready
    .then((reg) => (reg.sync ? reg.sync.register('sync-tareas') : null))
    .catch(() => null)
}

function Inicio({ tareas, pendientes, alternar, eliminar }) {
  const faltan = tareas.filter((t) => !t.hecha).length
  return (
    <section className="pantalla">
      <h2>Mis tareas</h2>
      <a className="boton" href="#/nueva">Agregar tarea</a>
      {tareas.length === 0 ? (
        <p className="vacio">No hay tareas todavía.</p>
      ) : (
        <ul id="lista" className="lista">
          {tareas.map((t) => (
            <li key={t.id} className={t.hecha ? 'hecha' : ''}>
              <input type="checkbox" className="check" checked={t.hecha} onChange={() => alternar(t)} />
              {t.foto && <img className="miniatura" src={t.foto} alt="Foto de la tarea" />}
              <div className="info">
                <span className="texto">{t.texto}</span>
                <small className={`estado ${pendientes.has(t.id) ? 'pendiente' : 'nube'}`}>
                  {pendientes.has(t.id) ? 'Pendiente de sincronizar' : 'Guardada en la nube'}
                </small>
              </div>
              <button className="borrar" title="Eliminar" onClick={() => eliminar(t)}>✕</button>
            </li>
          ))}
        </ul>
      )}
      <p className="contador">{faltan} pendiente(s) de {tareas.length}</p>
    </section>
  )
}

function Nueva({ agregar, avisar }) {
  const [texto, setTexto] = useState('')
  const [foto, setFoto] = useState(null)
  const [camaraEncendida, setCamaraEncendida] = useState(false)
  const video = useRef(null)

  useEffect(() => () => apagarCamara(), [])

  const abrirCamara = () => {
    setCamaraEncendida(true)
    setFoto(null)
    encenderCamara(video.current).catch((err) => {
      setCamaraEncendida(false)
      avisar('No se pudo abrir la cámara: ' + err.name)
    })
  }

  const tomarFoto = () => {
    setFoto(capturarFoto(video.current))
    setCamaraEncendida(false)
  }

  const elegirArchivo = (e) => {
    if (e.target.files[0]) fotoDesdeArchivo(e.target.files[0]).then(setFoto)
  }

  const guardar = (e) => {
    e.preventDefault()
    const t = texto.trim()
    if (!t) return
    apagarCamara()
    agregar(t, foto).then(() => { location.hash = '#/' })
  }

  return (
    <section className="pantalla">
      <h2>Nueva tarea</h2>
      <form id="form-tarea" className="form" onSubmit={guardar}>
        <input
          id="input-tarea"
          type="text"
          placeholder="Escribe una tarea..."
          autoComplete="off"
          autoFocus
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          required
        />
        <button type="submit">Guardar</button>
      </form>
      <div className="camara">
        <h3>Foto (opcional)</h3>
        <video ref={video} playsInline muted hidden={!camaraEncendida} />
        {foto && <img className="preview" src={foto} alt="Vista previa" />}
        <div className="acciones">
          {camaraDisponible() && !camaraEncendida && <button type="button" id="btn-camara" onClick={abrirCamara}>Abrir cámara</button>}
          {camaraEncendida && <button type="button" id="btn-capturar" onClick={tomarFoto}>Tomar foto</button>}
          {foto && <button type="button" id="btn-quitar" onClick={() => setFoto(null)}>Quitar foto</button>}
          <label className="archivo">
            Elegir imagen
            <input type="file" accept="image/*" capture="environment" hidden onChange={elegirArchivo} />
          </label>
        </div>
      </div>
    </section>
  )
}

function Acerca({ tareas, pendientes, online, sincronizar, avisar }) {
  const [permiso, setPermiso] = useState(estadoNotificaciones())
  const sw = navigator.serviceWorker && navigator.serviceWorker.controller ? 'Activo' : 'No activo'
  return (
    <section className="pantalla">
      <h2>Acerca de la app</h2>
      <p>PWA de tareas hecha con React y Vite. Guarda los datos en IndexedDB (local), los sincroniza con Firebase Realtime Database (remoto) y funciona sin conexión gracias al Service Worker generado por Workbox.</p>
      <table className="tabla">
        <tbody>
          <tr><th>Service Worker</th><td>{sw}</td></tr>
          <tr><th>Conexión</th><td>{online ? 'En línea' : 'Sin conexión'}</td></tr>
          <tr><th>Tareas locales (IndexedDB)</th><td>{tareas.length}</td></tr>
          <tr><th>Cambios pendientes</th><td>{pendientes.size}</td></tr>
          <tr><th>Notificaciones</th><td>{permiso}</td></tr>
          <tr><th>Cámara</th><td>{camaraDisponible() ? 'Disponible' : 'No disponible'}</td></tr>
          <tr><th>Base de datos remota</th><td className="url">{FIREBASE_URL}</td></tr>
        </tbody>
      </table>
      <div className="acciones">
        <button type="button" id="btn-notif" onClick={() => pedirPermisoNotificaciones().then(setPermiso)}>Activar notificaciones</button>
        <button
          type="button"
          id="btn-probar"
          onClick={() => (permiso === 'granted'
            ? notificar('Prueba de notificación', 'Las notificaciones de firstpwa funcionan.')
            : avisar('Primero activa las notificaciones'))}
        >
          Probar notificación
        </button>
        <button
          type="button"
          id="btn-sync"
          onClick={() => sincronizar().then(() => avisar(navigator.onLine ? 'Sincronización terminada' : 'Sin conexión: se sincronizará al volver'))}
        >
          Sincronizar ahora
        </button>
      </div>
    </section>
  )
}

export default function App() {
  const [ruta, setRuta] = useState(leerRuta())
  const [tareas, setTareas] = useState([])
  const [pendientes, setPendientes] = useState(new Set())
  const [online, setOnline] = useState(navigator.onLine)
  const [mensaje, setMensaje] = useState('')
  const [eventoInstalacion, setEventoInstalacion] = useState(null)
  const sincronizando = useRef(null)
  const temporizador = useRef(null)

  const avisar = useCallback((texto) => {
    setMensaje(texto)
    clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => setMensaje(''), 2500)
  }, [])

  const cargarLocal = useCallback(() => (
    Promise.all([leerTodos('tareas'), leerTodos('sync-tareas')]).then(([locales, cola]) => {
      setTareas(locales.sort((a, b) => b.fecha - a.fecha))
      setPendientes(new Set(cola.map((op) => op.id)))
    })
  ), [])

  const cargarRemoto = useCallback(() => {
    if (!navigator.onLine) return Promise.resolve()
    return fetch(urlFirebase(), { cache: 'no-store' })
      .then((resp) => {
        if (!resp.ok) throw new Error('Firebase HTTP ' + resp.status)
        return resp.json()
      })
      .then((datos) => Promise.all([datos || {}, leerTodos('sync-tareas')]))
      .then(([datos, cola]) => {
        const mapa = new Map(Object.keys(datos).map((id) => [id, { ...datos[id], id }]))
        cola.forEach((op) => {
          if (op.tipo === 'borrar') mapa.delete(op.id)
          else mapa.set(op.id, op.tarea)
        })
        const lista = Array.from(mapa.values())
        return limpiarAlmacen('tareas').then(() => Promise.all(lista.map((t) => guardarDato('tareas', t))))
      })
      .then(cargarLocal)
      .catch((error) => console.warn('Usando datos locales:', error.message))
  }, [cargarLocal])

  const sincronizar = useCallback(() => {
    if (!navigator.onLine) return registrarSyncEnSegundoPlano()
    if (sincronizando.current) return sincronizando.current
    sincronizando.current = sincronizarCola()
      .then((enviadas) => {
        if (enviadas > 0) {
          avisar(enviadas + ' cambio(s) sincronizado(s) con Firebase')
          notificar('Tareas sincronizadas', enviadas + ' cambio(s) enviados a la nube.')
        }
        return cargarRemoto()
      })
      .catch((error) => {
        console.warn('Sincronización pendiente:', error.message)
        return registrarSyncEnSegundoPlano()
      })
      .finally(() => { sincronizando.current = null; cargarLocal() })
    return sincronizando.current
  }, [avisar, cargarLocal, cargarRemoto])

  const encolar = useCallback((tipo, tarea) => {
    const op = { id: tarea.id, tipo, tarea: tipo === 'borrar' ? null : tarea, fecha: Date.now() }
    return guardarDato('sync-tareas', op).then(() => {
      sincronizar()
      return cargarLocal()
    })
  }, [sincronizar, cargarLocal])

  const agregar = (texto, foto) => {
    const tarea = { id: generarId(), texto, hecha: false, foto: foto || null, fecha: Date.now() }
    return guardarDato('tareas', tarea)
      .then(() => encolar('guardar', tarea))
      .then(() => {
        vibrar()
        avisar(navigator.onLine ? 'Tarea guardada' : 'Tarea guardada sin conexión, se enviará después')
        notificar('Nueva tarea', texto)
      })
  }

  const alternar = (tarea) => {
    const actualizada = { ...tarea, hecha: !tarea.hecha }
    guardarDato('tareas', actualizada).then(() => encolar('guardar', actualizada))
  }

  const eliminar = (tarea) => {
    borrarDato('tareas', tarea.id).then(() => encolar('borrar', { id: tarea.id }))
  }

  useEffect(() => {
    cargarLocal().then(sincronizar)

    const cambiarRuta = () => { apagarCamara(); setRuta(leerRuta()) }
    const alConectar = () => { setOnline(true); avisar('Conexión recuperada'); sincronizar() }
    const alDesconectar = () => { setOnline(false); avisar('Sin conexión: trabajando con datos locales') }
    const antesDeInstalar = (e) => { e.preventDefault(); setEventoInstalacion(e) }
    const mensajeSW = (e) => { if (e.data && e.data.tipo === 'sync-completo') cargarLocal().then(cargarRemoto) }

    window.addEventListener('hashchange', cambiarRuta)
    window.addEventListener('online', alConectar)
    window.addEventListener('offline', alDesconectar)
    window.addEventListener('beforeinstallprompt', antesDeInstalar)
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', mensajeSW)
    return () => {
      window.removeEventListener('hashchange', cambiarRuta)
      window.removeEventListener('online', alConectar)
      window.removeEventListener('offline', alDesconectar)
      window.removeEventListener('beforeinstallprompt', antesDeInstalar)
      if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('message', mensajeSW)
    }
  }, [])

  const instalar = async () => {
    if (!eventoInstalacion) return
    eventoInstalacion.prompt()
    await eventoInstalacion.userChoice
    setEventoInstalacion(null)
  }

  return (
    <>
      <header className="topbar">
        <h1>Tareas</h1>
        <span id="estado-red" className={`badge ${online ? '' : 'offline'}`}>{online ? 'En línea' : 'Sin conexión'}</span>
      </header>

      <nav className="menu">
        <a href="#/" className={ruta === '/' ? 'activo' : ''}>Inicio</a>
        <a href="#/nueva" className={ruta === '/nueva' ? 'activo' : ''}>Nueva tarea</a>
        <a href="#/acerca" className={ruta === '/acerca' ? 'activo' : ''}>Acerca</a>
      </nav>

      <main className="contenedor">
        {eventoInstalacion && (
          <button className="instalar" style={{ display: 'block' }} onClick={instalar}>
            Instalar aplicación
          </button>
        )}
        {ruta === '/' && <Inicio tareas={tareas} pendientes={pendientes} alternar={alternar} eliminar={eliminar} />}
        {ruta === '/nueva' && <Nueva agregar={agregar} avisar={avisar} />}
        {ruta === '/acerca' && <Acerca tareas={tareas} pendientes={pendientes} online={online} sincronizar={sincronizar} avisar={avisar} />}
      </main>

      <div className={`toast ${mensaje ? 'visible' : ''}`}>{mensaje}</div>
    </>
  )
}
