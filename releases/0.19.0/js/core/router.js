// Navigation par ancre : « #/rubrique/page ».
export const currentPath = () => {
  const [section, page] = window.location.hash.replace(/^#\/?/, '').split('/');
  return { section: section || 'accueil', page: page || '' };
};

// resolve(chemin) renvoie une fonction qui dessine la page et peut renvoyer
// une fonction de nettoyage.
export function createRouter(outlet, resolve, onChange) {
  let cleanup = null;
  let sequence = 0;
  let shown = '';

  async function render() {
    sequence += 1;
    const turn = sequence;
    const path = currentPath();
    const page = document.createElement('div');
    page.className = 'page';
    let dispose = null;
    let success = true;
    try {
      const view = await resolve(path);
      dispose = await view(page);
    } catch (e) {
      success = false;
      console.error(e);
      const message = document.createElement('p');
      message.className = 'notice ko';
      message.textContent = `Cette page n'a pas pu s'afficher : ${e.message}`;
      page.replaceChildren(message);
    }
    // Une navigation plus récente a eu lieu pendant le chargement.
    if (turn !== sequence) {
      if (typeof dispose === 'function') dispose();
      return true;
    }
    if (cleanup) cleanup();
    cleanup = typeof dispose === 'function' ? dispose : null;
    outlet.replaceChildren(page);
    const key = `${path.section}/${path.page}`;
    if (key !== shown) window.scrollTo(0, 0);
    shown = key;
    onChange(path);
    return success;
  }

  window.addEventListener('hashchange', render);
  return { render };
}
