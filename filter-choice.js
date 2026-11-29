// A placeholder passes the original unrestricted value to existing predicates.
// The selected option distinguishes an intentional All from an untouched field.
const choices = new Map();
const groups = [];
const owners = new Map();
const optionObservers = new WeakMap();
const page = document.body.dataset.filterPage;
const rules = [];

function group(name, ids, outputs, buttons = '') {
    const controls = ids.split(' ').filter(Boolean);
    const state = { name, controls, buttons };
    groups.push(state);
    for (const id of controls) owners.set(id, state);
    const targets = outputs.trim().split(/\s+/).map(target =>
        /^[\w-]+$/.test(target) ? '#' + target : target);
    rules.push(targets.map(target => 'html:not(.chosen-' + name + ') ' + target).join(',') + '{display:none!important}');
}
if (page === 'admin') {
    group('applications','application-filter-search application-filter-type application-filter-team application-filter-category application-filter-status application-filter-note application-filter-youtube application-filter-reference application-filter-image','registration-requests-list pagination-applications registration-application-bulk-bar');
    group('entries','reg-filter-cat reg-filter-stage reg-filter-gender reg-filter-participation reg-filter-event','registrations-container pagination-final-entries');
    group('participants','participant-search participant-filter-type participant-filter-team','participant-directory');
    group('students','inp-search-std filter-std-type filter-std-team filter-std-cat filter-std-class filter-std-gender','list-students-mobile table-students-desktop pagination-students [data-admin-action="export-csv"]');
    group('events','inp-search-ev filter-ev-cat filter-ev-stage filter-ev-type filter-ev-gender '+['rules','code','criteria','duration','eligibleClasses','maximumMark'].map(k=>'filter-ev-optional-'+k).join(' '),'list-events-mobile table-events-desktop pagination-events [data-admin-action="export-events"]');
    group('field-status','','master-event-field-rules master-event-field-count master-event-field-empty','[data-event-status-filter]');
    group('registration-export','registration-export-from registration-export-to registration-export-class registration-export-team registration-export-category registration-export-gender','registration-export-summary [data-admin-action="preview-registration-pdf"] [data-admin-action="export-registration-excel"]');
    group('student-report','student-report-category student-report-class student-report-gender student-report-team student-report-rank-filter','student-report-summary student-report-preview pagination-student-report [data-admin-action="preview-student-participation-pdf"] [data-admin-action="export-student-participation-excel"]');
    group('schedule','schedule-search schedule-filter-status schedule-filter-cat schedule-filter-gender schedule-filter-stage-type schedule-filter-day schedule-filter-stage','schedule-builder-body schedule-select-all');
    group('review','schedule-review-filter','schedule-print-area schedule-preview-status [data-admin-action="download-schedule-pdf"] [data-admin-action="export-schedule-review-excel"]');
    group('studio','studio-filter-team studio-filter-category studio-filter-type studio-filter-participation','studio-print-summary studio-print-sheets-grid studio-sheet-prev studio-sheet-next btn-studio-download-print-pdf');
    group('team-cards','team-id-filter-participation','team-id-preview team-id-preview-summary team-id-pagination-bar btn-download-team-id-cards');
    group('access','access-search-filter access-team-filter','access-filtered-list');
    group('assign','assign-category-filter assign-status-filter assign-stage-type-filter assign-date-filter assign-stage-filter','judge-assignment-table pagination-judge-assignments judge-assignments-list');
    group('judge-review','judge-review-search judge-review-category judge-review-stage judge-review-gender','judge-score-review');
    group('certificates','pc-category-select','pc-bulk-download');
}
if (page === 'register') {
    group('eligible','event-category event-stage event-type event-state','eligible-events');
    group('applications','application-status-filter application-stage-filter application-category-filter','my-applications');
}
if (page === 'team') {
    group('applications','team-application-status-filter team-application-category-filter','team-applications-list');
    group('events','filter-event-search filter-event-cat filter-event-stage filter-event-gender filter-event-status','team-events-grid');
    group('registrations','myreg-cat-filter myreg-gender-filter','myreg-student-grid');
    group('schedule','team-schedule-search team-schedule-date team-schedule-category team-schedule-gender','team-schedule-list team-schedule-pagination');
    group('reports','report-cat-select report-gender-filter report-status-filter','report-print-area [onclick="downloadReportPDF()"] [onclick="downloadReportExcel()"]');
    group('notifications','','notif-list','[id^="n-btn-"]');
}
if (page === 'index') group('schedule','public-schedule-search public-schedule-date public-schedule-category','public-schedule-list public-schedule-pagination');
if (page === 'publish') {
    group('entry','filter-cat filter-stage filter-gender filter-judge filter-publish-state filter-event','pending-list');
    group('results','list-search list-filter-cat list-filter-stage list-filter-gender list-filter-status','results-list count-results');
}
if (page === 'tv-control') group('results','filter-category filter-stage filter-gender','category-results');
if (page === 'results') {
    group('results','','results-container','#gender-filters button,#cat-filters button');
}
if (page === 'judge') {
    for (const [tab,id] of [['assignments','assigned-events'],['drafts','judge-drafts'],['submitted','judge-submitted']]) {
        group(tab,['search','category','gender','type'].map(k=>'judge-'+tab+'-'+k).join(' '),'#'+id+'>div.grid #'+id+'>section>p');
    }
}

const style = document.createElement('style');
style.textContent = rules.join('\n');
document.head.append(style);

function update(group) {
    const active = group.controls.some(id=>choices.has(id)) || group.buttonChoices?.size;
    document.documentElement.classList.toggle('chosen-' + group.name, Boolean(active));
}
function controlId(el) {
    return el.id || (el.matches('[data-judge-filter]') ? 'judge-'+el.dataset.tab+'-'+el.dataset.filter : '');
}
function syncSelect(select) {
    const id = controlId(select);
    const state = owners.get(id);
    if (!state) return;
    if (!optionObservers.has(select)) {
        const observer = new MutationObserver(()=>syncSelect(select));
        observer.observe(select,{childList:true});
        optionObservers.set(select,observer);
    }
    const all = Array.from(select.options).find(o=>!o.hasAttribute('data-filter-placeholder') && (/\ball\b/i.test(o.text) || ['Single & Group','Boys/Girls/Both','On / Off Stage'].includes(o.text)));
    if (!all || select.disabled) return;
    let placeholder = select.querySelector('[data-filter-placeholder]');
    if (!placeholder) {
        placeholder = new Option('Select…', all.value);
        placeholder.dataset.filterPlaceholder = '';
        select.add(placeholder,0);
    }
    const saved = choices.get(id);
    const match = saved === undefined ? null : Array.from(select.options).find(o=>o!==placeholder && o.value===saved);
    if (!match) choices.delete(id);
    (match || placeholder).selected = true;
    update(state);
}
function capture(event) {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement || select instanceof HTMLInputElement)) return;
    const id = controlId(select), state = owners.get(id);
    if (!state) return;
    if (select instanceof HTMLInputElement ? !select.value.trim() : select.selectedOptions[0]?.hasAttribute('data-filter-placeholder')) choices.delete(id);
    else choices.set(id,select.value);
    update(state);
}
document.addEventListener('change',capture,true);
document.addEventListener('input',capture,true);
document.addEventListener('reset',event=>{
    for (const select of event.target.querySelectorAll('select')) {
        const id = controlId(select);
        if (owners.has(id)) { choices.delete(id); queueMicrotask(()=>syncSelect(select)); }
    }
});
const buttonGroups = groups.filter(g=>g.buttons);
function syncButtons(container, state) {
    if (!container) return;
    const buttons = Array.from(container.children).filter(el=>el.matches(state.buttons) && !el.hasAttribute('data-choice-prompt'));
    if (!buttons.length) return;
    state.buttonChoices ||= new Set();
    let prompt = container.querySelector(':scope > [data-choice-prompt]');
    if (!prompt) {
        prompt = document.createElement('button');
        prompt.type = 'button';
        prompt.dataset.choicePrompt = '';
        prompt.textContent = 'Select…';
        prompt.className = 'rounded-full border px-3 py-1 text-xs';
        buttons[0].before(prompt);
        prompt.onclick = () => {
            const all = Array.from(container.children).find(el=>el.textContent.trim()==='All');
            all?.click();
            state.buttonChoices.delete(container);
            syncButtons(container,state);
            update(state);
        };
    }
    const untouched = !state.buttonChoices.has(container);
    prompt.setAttribute('aria-pressed',String(untouched));
    container.toggleAttribute('data-awaiting-choice',untouched);
}
style.textContent += `
    [data-choice-prompt][aria-pressed=true]{background:#334155;color:white}
    [data-awaiting-choice] button:not([data-choice-prompt]){background:#f1f5f9!important;color:#475569!important;box-shadow:none}
`;
document.addEventListener('click',event=>{
    for (const state of buttonGroups) {
        const button = event.target.closest(state.buttons);
        if (!button || button.hasAttribute('data-choice-prompt')) continue;
        state.buttonChoices ||= new Set();
        state.buttonChoices.add(button.parentElement);
        syncButtons(button.parentElement,state);
        update(state);
    }
},true);
function discover(node) {
    if (node.nodeType!==1 || node.tagName==='OPTION') return;
    if (node.matches('select')) syncSelect(node);
    for (const select of node.querySelectorAll('select')) syncSelect(select);
    for (const state of buttonGroups) {
        const containers = new Set();
        if (node.matches(state.buttons)) containers.add(node.parentElement);
        node.querySelectorAll(state.buttons).forEach(el=>containers.add(el.parentElement));
        containers.forEach(container=>syncButtons(container,state));
    }
}
discover(document.body);
new MutationObserver(records=>{
    for (const record of records) for (const node of record.addedNodes) discover(node);
}).observe(document.body,{childList:true,subtree:true});
