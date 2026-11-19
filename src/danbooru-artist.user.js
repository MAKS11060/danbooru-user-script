// ==UserScript==
// @name         Danbooru Artist on X.com (Twitter)
// @namespace    https://danbooru.donmai.us/
// @version      1.0.8
// @description  Adds a Danbooru icon to quickly open a profile on Danbooru
// @author       MAKS11060
// @icon         https://danbooru.donmai.us/favicon.ico
// @homepage     https://github.com/MAKS11060/danbooru-user-script
// @downloadURL  https://github.com/MAKS11060/danbooru-user-script/raw/main/src/danbooru-artist.user.js
// @updateURL    https://github.com/MAKS11060/danbooru-user-script/raw/main/src/danbooru-artist.user.js
// @match        https://x.com/*
// @match        https://twitter.com/*
// @grant        GM_getResourceURL
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @resource     danbooruIcon https://www.google.com/s2/favicons?sz=64&domain=https://danbooru.donmai.us/favicon.ico
// @connect      danbooru.donmai.us
// @run-at       document-end
// ==/UserScript==

'use strict'

const CACHE_KEY = 'danbooruCache_v2'
const ICON_CLASS = 'danbooru-icon'
const LOG_PREFIX = '[Danbooru-artist]'

const UA = 'github.com/MAKS11060/danbooru-user-script user #1055579'

// ==================== Locals ====================
const lang = navigator.language.split('-')[0]
const locals = {
  openOnDanbooru: {
    en: 'Open on Danbooru',
    ru: 'Открыть на Danbooru',
  },
  checkOnDanbooru: {
    en: 'Check on danbooru',
    ru: 'Проверить на Danbooru',
  },
}

function getText(key) {
  return locals[key][lang] ?? locals[key]['en']
}

// ==================== Cache ====================
function loadCache() {
  const saved = GM_getValue(CACHE_KEY, '{}')
  try {
    const obj = JSON.parse(saved)
    const cache = new Map(Object.entries(obj))
    console.log(`${LOG_PREFIX}[cache] load`, cache.size)
    return cache
  } catch (e) {
    console.log(`${LOG_PREFIX}[cache] load empty`)
    return new Map()
  }
}

function saveCache() {
  GM_setValue(CACHE_KEY, JSON.stringify(Object.fromEntries(cache)))
}

function invalidateCache(username) {
  if (cache.has(username)) {
    cache.delete(username)
    pending.delete(username)
    saveCache()
    console.log(`${LOG_PREFIX}[cache] invalidated`, username)
  }
}

// ==================== Find Button ====================
function findActionsContainer(postActions) {
  // Самый надёжный вариант по реальному HTML
  let right = postActions.querySelector('div.-me-\\[5px\\]')
  if (right) return right

  // fallback на классы
  right = postActions.querySelector('div[class*="-me-"][class*="shrink-0"]')
  if (right) return right

  // ещё один fallback — последний ребёнок, который flex + shrink-0
  for (const child of postActions.children) {
    if (child.classList.contains('flex') && child.classList.contains('shrink-0')) {
      return child
    }
  }

  return postActions.lastElementChild || null
}

function getUsername(root) {
  const links = root.querySelectorAll('a[href^="/"]')
  for (const a of links) {
    const href = a.getAttribute('href') || ''
    // только профиль: /username, без /status/
    const m = href.match(/^\/([A-Za-z0-9_]+)(?:\/|$)/)
    if (m && !href.includes('/status/')) {
      return m[1]
    }
  }
  return null
}

function processAll() {
  document.querySelectorAll('[class*="post-actions"]').forEach((postActions) => {
    // уже есть иконка в этом посте?
    if (postActions.querySelector('.' + ICON_CLASS)) return

    const actionsContainer = findActionsContainer(postActions)
    if (!actionsContainer) return

    // username берём из всего post-actions (там и имя, и @handle)
    const username = getUsername(postActions)
    if (!username) return

    checkDanbooru(username).then((artistId) => {
      addIcon(actionsContainer, username, artistId)
    })
  })
}

// ==================== Main ====================
function checkDanbooru(username) {
  if (cache.has(username)) {
    console.log(`${LOG_PREFIX}[cache] match`, username)
    return Promise.resolve(cache.get(username))
  }

  return pending.getOrInsertComputed(username, () => {
    return new Promise((resolve) => {
      const url = new URL('https://danbooru.donmai.us/artist_urls.json')
      url.searchParams.set('only', 'artist_id')
      url.searchParams.set('search[url]', `https://x.com/${username}`)
      GM_xmlhttpRequest({
        method: 'GET',
        url,
        headers: {
          'accept': 'application/json',
          'user-agent': UA
        },
        onload: (r) => {
          if (r.status === 200) {
            try {
              const json = JSON.parse(r.responseText)
              if (Array.isArray(json) && json.length > 0 && json[0].artist_id) {
                cache.set(username, json[0].artist_id)
              } else if (Array.isArray(json) && json.length === 0) {
                cache.set(username, null)
              }
            } catch (e) {
              console.error(LOG_PREFIX, e)
            }
            saveCache()
            console.log(`${LOG_PREFIX}[cache] put`, username, cache.get(username))
          } else if (r.status === 403) { // CF block
            console.error(`${LOG_PREFIX} 403`, r.responseText, r)
          }
          pending.delete(username)
          resolve(cache.get(username))
        },
        onerror: () => {
          pending.delete(username)
          resolve(null)
        },
      })
    })
  })
}

function addIcon(container, username, artistId) {
  if (container.querySelector('.' + ICON_CLASS)) return

  const wrapper = document.createElement('span')
  wrapper.className = ICON_CLASS
  wrapper.style.margin = '0'
  wrapper.style.marginRight = '2px'
  wrapper.style.display = 'inline-flex'
  wrapper.style.alignItems = 'center'
  wrapper.style.flexShrink = '0'
  wrapper.style.userSelect = 'none'

  if (artistId) { // Link to Danbooru Artist
    const a = document.createElement('a')
    a.href = `https://danbooru.donmai.us/artists/${artistId}`
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    a.title = getText('openOnDanbooru')

    const img = document.createElement('img')
    img.src = GM_getResourceURL('danbooruIcon')
    img.alt = 'Danbooru'
    img.style.width = '19px'
    img.style.height = '19px'
    img.style.verticalAlign = 'middle'

    a.appendChild(img)
    wrapper.appendChild(a)
  } else { // button for manual re-check
    const button = document.createElement('button')
    button.style.background = 'none'
    button.style.border = 'none'
    button.style.cursor = 'pointer'
    button.style.padding = '0'
    button.style.display = 'inline-flex'
    button.style.alignItems = 'center'
    button.style.gap = '4px'
    button.title = getText('checkOnDanbooru')
    button.type = 'button'

    const img = document.createElement('img')
    img.src = GM_getResourceURL('danbooruIcon')
    img.alt = 'Danbooru'
    img.style.width = '19px'
    img.style.height = '19px'
    img.style.verticalAlign = 'middle'
    img.style.opacity = '0.35'

    button.appendChild(img)

    button.onclick = (e) => {
      button.disabled = true
      e.preventDefault()
      e.stopPropagation()
      invalidateCache(username)
      checkDanbooru(username).then((id) => {
        if (id) {
          container.querySelector('.' + ICON_CLASS)?.remove() // rm old btn
          addIcon(container, username, id) // add new btn
        }
        button.disabled = false
      })
    }

    wrapper.appendChild(button)
  }

  const before = container.firstElementChild
  if (before) {
    container.insertBefore(wrapper, before)
  } else {
    container.appendChild(wrapper)
  }
}

// ===================== Polyfill =====================
// https://github.com/tc39/proposal-upsert?tab=readme-ov-file#polyfill
Map.prototype.getOrInsertComputed ??= function(key, callbackFunction) {
  if (!this.has(key)) this.set(key, callbackFunction(key))
  return this.get(key)
}

// ==================== Entrypoint ====================
const cache = loadCache()
const pending = new Map()

const observer = new MutationObserver(processAll)
observer.observe(document.body, {childList: true, subtree: true})

// window.addEventListener('load', processAll)
// processAll()

console.log(`%c${LOG_PREFIX} loaded!`, 'color: #ff6b9d; font-weight: bold')
