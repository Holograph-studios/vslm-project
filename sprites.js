/* ==========================================================================
   Mog1 Cute Sprites (sprites.js)
   8 kawaii inline SVG avatars for Grok-style bots & Mini1 Dots
   Exposes window.Mog1Sprites = { SPRITES, LIST, isSprite, render }
   ========================================================================== */
(function () {
  'use strict';

  var SPRITES = {
    'spark-bot': {
      label: 'Spark Bot',
      svg: '<path d="M16 3 L14 8 H17 L15 12" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
           '<rect x="7" y="11" width="18" height="14" rx="5" fill="rgba(255,255,255,0.22)" stroke="#fff" stroke-width="1.8"/>' +
           '<circle cx="12.5" cy="17.5" r="1.8" fill="#fff" class="mini-sprite-eye"/>' +
           '<circle cx="19.5" cy="17.5" r="1.8" fill="#fff" class="mini-sprite-eye"/>' +
           '<path d="M13 21.5 Q16 23.5 19 21.5" stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none"/>'
    },
    'grok-orb': {
      label: 'Grok Orb',
      svg: '<circle cx="16" cy="16" r="10.5" fill="rgba(255,255,255,0.18)" stroke="#fff" stroke-width="1.8"/>' +
           '<ellipse cx="16" cy="16" rx="13" ry="4.5" transform="rotate(-22 16 16)" stroke="#fff" stroke-width="1.4" fill="none" opacity="0.85"/>' +
           '<circle cx="13" cy="15.5" r="1.6" fill="#fff" class="mini-sprite-eye"/>' +
           '<circle cx="19" cy="15.5" r="1.6" fill="#fff" class="mini-sprite-eye"/>' +
           '<path d="M14 19.5 Q16 21 18 19.5" stroke="#fff" stroke-width="1.5" stroke-linecap="round" fill="none"/>'
    },
    'cat-dot': {
      label: 'Cat Dot',
      svg: '<path d="M8 13 L10 6 L14.5 10.5 H17.5 L22 6 L24 13 C25 18 22 25 16 25 C10 25 7 18 8 13 Z" fill="rgba(255,255,255,0.2)" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/>' +
           '<circle cx="12.5" cy="16.5" r="1.6" fill="#fff" class="mini-sprite-eye"/>' +
           '<circle cx="19.5" cy="16.5" r="1.6" fill="#fff" class="mini-sprite-eye"/>' +
           '<path d="M14.5 19.5 Q16 21 17.5 19.5" stroke="#fff" stroke-width="1.5" stroke-linecap="round" fill="none"/>'
    },
    'astro-bot': {
      label: 'Astro Bot',
      svg: '<circle cx="16" cy="16" r="10" fill="rgba(255,255,255,0.18)" stroke="#fff" stroke-width="1.8"/>' +
           '<rect x="9.5" y="11.5" width="13" height="8" rx="4" fill="rgba(0,0,0,0.28)" stroke="#fff" stroke-width="1.4"/>' +
           '<circle cx="13" cy="15.5" r="1.5" fill="#fff" class="mini-sprite-eye"/>' +
           '<circle cx="19" cy="15.5" r="1.5" fill="#fff" class="mini-sprite-eye"/>' +
           '<circle cx="16" cy="4.5" r="1.6" fill="#fff"/>'
    },
    'pixel-cub': {
      label: 'Pixel Cub',
      svg: '<rect x="7" y="9" width="18" height="16" rx="2.5" fill="rgba(255,255,255,0.2)" stroke="#fff" stroke-width="1.8"/>' +
           '<rect x="9" y="5" width="4" height="4" rx="1" fill="#fff"/>' +
           '<rect x="19" y="5" width="4" height="4" rx="1" fill="#fff"/>' +
           '<rect x="11" y="14.5" width="3" height="3.2" rx="0.6" fill="#fff" class="mini-sprite-eye"/>' +
           '<rect x="18" y="14.5" width="3" height="3.2" rx="0.6" fill="#fff" class="mini-sprite-eye"/>' +
           '<rect x="14" y="20" width="4" height="1.8" rx="0.8" fill="#fff"/>'
    },
    'leaf-sprout': {
      label: 'Leaf Sprout',
      svg: '<path d="M16 11 C16 6 22 5 23 9 C20 11 17 11 16 11 Z" fill="#fff"/>' +
           '<path d="M16 11 C16 7 11 6 10 9.5 C12.5 11 15 11 16 11 Z" fill="rgba(255,255,255,0.8)"/>' +
           '<circle cx="16" cy="18.5" r="8" fill="rgba(255,255,255,0.2)" stroke="#fff" stroke-width="1.8"/>' +
           '<circle cx="13" cy="18" r="1.5" fill="#fff" class="mini-sprite-eye"/>' +
           '<circle cx="19" cy="18" r="1.5" fill="#fff" class="mini-sprite-eye"/>' +
           '<path d="M14 21 Q16 22.5 18 21" stroke="#fff" stroke-width="1.5" stroke-linecap="round" fill="none"/>'
    },
    'flame-fox': {
      label: 'Flame Fox',
      svg: '<path d="M8 9 L13 12.5 H19 L24 9 L23 19 C22 23.5 19 26 16 26 C13 26 10 23.5 9 19 Z" fill="rgba(255,255,255,0.2)" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/>' +
           '<circle cx="12.8" cy="17.5" r="1.5" fill="#fff" class="mini-sprite-eye"/>' +
           '<circle cx="19.2" cy="17.5" r="1.5" fill="#fff" class="mini-sprite-eye"/>' +
           '<polygon points="14.5,20.5 17.5,20.5 16,22.2" fill="#fff"/>'
    },
    'star-blob': {
      label: 'Star Blob',
      svg: '<path d="M16 5 L19 11.5 L26 12.5 L21 17.5 L22.2 24.5 L16 21.2 L9.8 24.5 L11 17.5 L6 12.5 L13 11.5 Z" fill="rgba(255,255,255,0.22)" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/>' +
           '<circle cx="13.5" cy="16" r="1.4" fill="#fff" class="mini-sprite-eye"/>' +
           '<circle cx="18.5" cy="16" r="1.4" fill="#fff" class="mini-sprite-eye"/>' +
           '<path d="M14.2 19 Q16 20.5 17.8 19" stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none"/>'
    }
  };

  var LIST = Object.keys(SPRITES).map(function (id) {
    return { id: id, label: SPRITES[id].label };
  });

  function extractId(val) {
    var s = String(val || '').trim();
    if (s.indexOf('sprite:') === 0) s = s.slice(7);
    return SPRITES[s] ? s : null;
  }

  function isSprite(val) {
    return extractId(val) !== null;
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function render(idOrEmoji, size) {
    var px = Number(size) || 20;
    var id = extractId(idOrEmoji);
    if (id) {
      return '<svg class="mini-sprite-svg" width="' + px + '" height="' + px + '" viewBox="0 0 32 32" aria-hidden="true">' +
        SPRITES[id].svg +
        '</svg>';
    }
    return escapeHtml(idOrEmoji || '⚡');
  }

  window.Mog1Sprites = {
    SPRITES: SPRITES,
    LIST: LIST,
    isSprite: isSprite,
    render: render
  };
})();
