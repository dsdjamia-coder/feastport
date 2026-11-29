export function mountProfileBadge(host, profile, options = {}) {
    const color = /^#[\da-f]{6}$/i.test(profile.color) ? profile.color : '#24aee4';
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
        :host{display:block;width:100%;max-width:390px;margin:auto;font:500 1rem/1.35 Inter,system-ui,sans-serif;color:#14212b}
        *{box-sizing:border-box}.stage{perspective:1000px}.card{position:relative;aspect-ratio:3/4;transform-style:preserve-3d;transition:transform .55s ease}.turned{transform:rotateY(180deg)}
        .face{position:absolute;inset:0;backface-visibility:hidden;overflow:hidden;background:white;border-radius:8%;box-shadow:0 14px 34px #15212d26;text-align:center}.back{transform:rotateY(180deg);display:grid;place-content:center;padding:8%;border-top:10px solid var(--team)}.back img{width:100%;height:100%;object-fit:contain;position:absolute;inset:0}
        header{height:29%;background:#071310;overflow:hidden}header img{width:100%;height:100%;object-fit:cover}.logo{position:absolute;top:4%;left:5%;width:12%;aspect-ratio:1;object-fit:contain;background:white;border-radius:20%;padding:3px}
        .portrait{position:absolute;top:14%;left:26%;width:48%;aspect-ratio:1;background:white;border:clamp(8px,2vw,16px) solid var(--team);border-radius:50%;display:grid;place-items:center;font-size:2rem;font-weight:800;box-shadow:0 8px 20px #0002}.portrait img{width:100%;height:100%;position:absolute;inset:0;object-fit:cover;border-radius:50%}
        .body{position:absolute;inset:52% 5% 10%;display:flex;flex-direction:column;justify-content:space-evenly}strong{font-size:clamp(1.05rem,4vw,1.6rem);line-height:1.08;overflow-wrap:anywhere}dl{display:flex;flex-wrap:wrap;justify-content:center;margin:0;gap:.3rem 0}dl div{width:33%}dt{font-size:.6rem;letter-spacing:.09em;color:#526171;text-transform:uppercase}dd{font-size:.8rem;font-weight:750;margin:0;overflow-wrap:anywhere}footer{position:absolute;bottom:0;width:100%;height:10%;display:grid;place-items:center;background:linear-gradient(58deg,#071310 66%,white 66% 73%,var(--team) 73%)}footer span{background:white;border-radius:2rem;padding:.15rem .8rem;font-size:.7rem;font-weight:800}.actions{display:flex;justify-content:center;gap:.5rem;margin:.85rem auto}button{font:inherit;font-size:.85rem;padding:.45rem .85rem;border-radius:2rem;background:white;border:1px solid #bac6cb;cursor:pointer}button:focus-visible{outline:3px solid #3765bd}@media(prefers-reduced-motion:reduce){.card{transition:none}}
        </style><div class="stage"><div class="card"><div class="face front"><header></header><div class="portrait"></div><div class="body"><strong></strong><small></small><dl></dl></div><footer><span></span></footer></div><div class="back face" aria-hidden="true"></div></div></div><div class="actions"><button type="button" aria-pressed="false">Flip card</button></div>`;
    host.style.setProperty('--team', color);
    const find = selector => root.querySelector(selector);
    const photo = (parent, src, className = '') => {
        const img = document.createElement('img');
        img.alt = '';
        img.className = className;
        img.src = src;
        parent.append(img);
    };
    if (profile.header) photo(find('header'), profile.header);
    else if (profile.logo) photo(find('.front'), profile.logo, 'logo');
    if (profile.photo) photo(find('.portrait'), profile.photo);
    else find('.portrait').textContent = (profile.name || 'P').slice(0,1);
    find('strong').textContent = profile.name;
    find('small').textContent = 'Chest ' + (profile.chest || '—');
    find('footer span').textContent = profile.festival || 'Festival';
    for (const [label,value] of Object.entries(profile.fields)) {
        const group = document.createElement('div');
        const title = document.createElement('dt');
        const detail = document.createElement('dd');
        title.textContent = label;
        detail.textContent = value || '—';
        group.append(title,detail);
        find('dl').append(group);
    }
    if (options.artwork) photo(find('.back'), 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(options.artwork));
    else {
        const heading = document.createElement('strong');
        heading.textContent = profile.festival || 'Festival ID';
        const details = document.createElement('p');
        details.textContent = [profile.name,profile.fields.Team,profile.category].filter(Boolean).join(' · ');
        find('.back').append(heading,details);
    }
    find('button').onclick = event => {
        const turned = find('.card').classList.toggle('turned');
        event.currentTarget.setAttribute('aria-pressed', String(turned));
        find('.front').setAttribute('aria-hidden',String(turned));
        find('.back').setAttribute('aria-hidden',String(!turned));
    };
    if (options.editPhoto) {
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.textContent = 'Edit photo';
        edit.onclick = options.editPhoto;
        find('.actions').append(edit);
    }
}
