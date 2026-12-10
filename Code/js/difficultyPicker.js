window.DifficultyPicker = {
    show(saveData, audio, onConfirm) {
        const diffs = VOIDHOP.DIFFICULTIES;
        const colors = { easy: '#00e5ff', medium: '#a259ff', hard: '#ff4d6d' };
        let confirmed = false;
        const panel = VoidUI.openMenuPanel({
            id: 'difficulty-overlay', title: 'SELECT A DIFFICULTY',
            subtitle: 'Choose your run challenge', icon: '⚡', size: 'md',
            panelClass: 'vh-menu-panel--difficulty', bodyClass: 'diff-menu-body',
            body: '<div class="diff-grid" id="diff-grid"></div>',
            closeText: 'BACK', closePlacement: 'footer', showClose: true,
            onClose() { if (confirmed) onConfirm?.(); },
        });
        if (!panel) return;
        const grid = panel.body.querySelector('#diff-grid');
        Object.entries(diffs).forEach(([key, d]) => {
            const high = (saveData.highScores && saveData.highScores[key]) || 0;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'diff-card';
            btn.setAttribute('aria-pressed', saveData.difficulty === key ? 'true' : 'false');
            btn.style.setProperty('--diff-color', colors[key] || 'var(--vh-violet)');
            btn.innerHTML = `
                <div class="diff-top"><div class="diff-name">${VoidUI.esc(d.label)}</div>
                <div class="diff-high">${high > 0 ? `★ ${high.toLocaleString()}` : '★ —'}</div></div>
                <div class="diff-desc">${VoidUI.esc(d.desc)}</div>`;
            btn.onmouseenter = () => audio?.playButtonHover?.();
            btn.onclick = () => {
                audio?.playGameEnter?.();
                saveData.difficulty = key;
                SaveData.saveNow(saveData);
                confirmed = true;
                panel.close();
            };
            grid.appendChild(btn);
        });
        grid.querySelector('.diff-card')?.focus({ preventScroll: true });
    },
};
