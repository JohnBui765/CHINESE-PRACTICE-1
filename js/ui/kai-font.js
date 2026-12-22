// The handwriting (楷体) font: two choices, as on Hanzi Grid (setting kaiFont).
//   'kaiti' (default): Windows' own KaiTi, used from this computer by its name. Nothing is
//            copied into the app or the repo (Microsoft's licence), and the browser asks
//            nothing: the app only draws on screen, so unlike Hanzi Grid (which embeds the font
//            in its PDFs and reads its bytes with Local Font Access) it needs no file.
//   'ukai':  the backup, AR PL UKai CN (fonts/ukai-cn.ttf), which ships with the app and works
//            on every device. It draws a few characters in the older Taiwan form (真 as 眞).
// Every handwriting-style text has the class .kai, whose font is the CSS variable
// --kai-family (css/screens/hanzi.css). This file points that variable at KaiTi, or back at the
// backup. iPhones, iPads, Macs and Android phones have no KaiTi: they use the backup, and
// Settings says so. The app never switches quietly: fontStatus() says which font is in use and why.

export const KAI_FONTS = [
  { value: 'kaiti', label: 'KaiTi' },
  { value: 'ukai', label: 'Backup (UKai)' },
];

// The names Windows gives KaiTi (English, Chinese, and Windows XP's KaiTi_GB2312).
const KAITI_SOURCE = "local('KaiTi'), local('楷体'), local('KaiTi_GB2312')";
const FAMILY = 'CP KaiTi';
const BACKUP = "'Hanzi Kai', serif";

let status = { choice: 'kaiti', using: 'ukai', text: 'Loading the handwriting font…' };
let loading = null; // the KaiTi FontFace being looked for (once per app start)
let wanted = 0; // the newest applyKaiFont call wins

// Looks for KaiTi on this device once: true when it is there.
function findKaiTi() {
  if (!loading) {
    loading = (async () => {
      if (typeof FontFace !== 'function' || !document.fonts) return false;
      try {
        const face = new FontFace(FAMILY, KAITI_SOURCE);
        await face.load();
        document.fonts.add(face);
        return true;
      } catch {
        return false;
      }
    })();
  }
  return loading;
}

// Uses the chosen font everywhere ('kaiti' or 'ukai'). Returns the status.
export async function applyKaiFont(choice) {
  const call = ++wanted;
  const pick = choice === 'ukai' ? 'ukai' : 'kaiti';
  const root = document.documentElement;
  if (pick === 'ukai') {
    root.style.setProperty('--kai-family', BACKUP);
    status = { choice: 'ukai', using: 'ukai', text: 'Using the backup font (UKai), as you chose. It draws a few characters in the older form, like 眞 for 真.' };
    return status;
  }
  const found = await findKaiTi();
  if (call !== wanted) return status; // the owner picked again meanwhile
  if (found) {
    root.style.setProperty('--kai-family', `'${FAMILY}', ${BACKUP}`);
    status = { choice: 'kaiti', using: 'kaiti', text: 'Using KaiTi from this computer.' };
  } else {
    root.style.setProperty('--kai-family', BACKUP);
    status = {
      choice: 'kaiti', using: 'ukai',
      text: 'KaiTi is not on this device (it comes with Windows; iPhone, iPad and Mac don\u2019t have it), so the app uses the backup font, UKai. It draws a few characters in the older form, like 眞 for 真.',
    };
  }
  return status;
}

// { choice, using: 'kaiti' | 'ukai', text } of the last applyKaiFont.
export function fontStatus() {
  return status;
}
