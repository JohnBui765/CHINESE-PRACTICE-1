// Screen registry. Each module's default export is a factory
// (params, ctx) => { el, title?, onShow?, onHide?, onDestroy?, beforeLeave?, swipeBack?, missing? }.
import today from './today.js';
import lists from './lists.js';
import settings from './settings.js';
import importScreen from './import.js';
import listDetail from './list-detail.js';
import families from './families.js';
import family from './family.js';
import passages from './passages.js';
import passage from './passage.js';
import passageImport from './passage-import.js';
import practice from './practice/practice.js';
import results from './practice/results.js';
import tests from './tests.js';
import test from './test.js';
import testRun from './test-run.js';
import testResults from './test-results.js';
import basics from './basics.js';
import basicsLesson from './basics-lesson.js';
import basicsQuiz from './basics-quiz.js';
import packImport from './pack-import.js';

export function registerScreens(register) {
  register('today', today);
  register('lists', lists);
  register('passages', passages);
  register('families', families);
  register('settings', settings);
  register('import', importScreen); // modal; params {} or { listId }
  register('list', listDetail); // params { listId }
  register('passage', passage); // params { passageId }
  register('passage-import', passageImport); // modal; params {} or { passageId }
  register('family', family); // params { key }: a character, a side form, 阝L or 阝R
  register('practice', practice, { persist: false }); // modal, params see practice.js
  register('results', results, { persist: false }); // modal
  register('tests', tests); // the unit tests, from the Lists tab
  register('test', test); // params { testId }
  register('test-run', testRun, { persist: false }); // modal; params { testId, mode } or { runId } or { runId, review, at }
  register('test-results', testResults, { persist: false }); // modal; params { runId }
  register('basics', basics); // Basics (入门): the seven lessons, from the Families tab or Today
  register('basics-lesson', basicsLesson); // params { id }
  register('basics-quiz', basicsQuiz, { persist: false }); // modal; params { id }
  register('pack-import', packImport, { persist: false }); // modal: import a picture pack (.zip)
}
