// Envoi d'un fichier vers Fichiers / iCloud Drive.
// Le partage doit partir directement du toucher : le fichier est préparé à l'avance.
function download(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Renvoie une promesse : « shared », « downloaded » ou « cancelled ».
// asText : si le type est refusé, proposer le même contenu en texte (sauvegardes JSON) ; false pour un PDF.
export function shareFile(file, { asText: textFallback = true } = {}) {
  // Certaines versions refusent le type JSON : on propose alors le même contenu en texte.
  const asText = new File([file], file.name.replace(/\.json$/, '.txt'), { type: 'text/plain' });
  const usable = navigator.canShare && (textFallback ? [file, asText] : [file]).find((f) => navigator.canShare({ files: [f] }));
  if (!usable) {
    download(file);
    return Promise.resolve('downloaded');
  }
  return navigator.share({ files: [usable] }).then(() => 'shared', (error) => {
    if (error.name === 'AbortError') return 'cancelled';
    throw new Error(`Le partage a été refusé : ${error.message}`);
  });
}
