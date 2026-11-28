let flujoCamara = null

export function camaraDisponible() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

export function encenderCamara(video) {
  return navigator.mediaDevices
    .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
    .then((flujo) => {
      flujoCamara = flujo;
      video.srcObject = flujo;
      return video.play();
    });
}

export function apagarCamara() {
  if (flujoCamara) {
    flujoCamara.getTracks().forEach((pista) => pista.stop());
    flujoCamara = null;
  }
}

export function reducirImagen(origen, anchoOrigen, altoOrigen) {
  const maximo = 320;
  const escala = Math.min(1, maximo / anchoOrigen);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(anchoOrigen * escala);
  canvas.height = Math.round(altoOrigen * escala);
  canvas.getContext('2d').drawImage(origen, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.6);
}

export function capturarFoto(video) {
  const foto = reducirImagen(video, video.videoWidth, video.videoHeight);
  apagarCamara();
  return foto;
}

export function fotoDesdeArchivo(archivo) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => {
      const img = new Image();
      img.onload = () => resolve(reducirImagen(img, img.width, img.height));
      img.onerror = reject;
      img.src = lector.result;
    };
    lector.onerror = reject;
    lector.readAsDataURL(archivo);
  });
}
