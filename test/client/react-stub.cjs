'use strict';
/**
 * Minimal React stub for test/client checks.
 * createElement builds plain element objects ({ $$el, type, props });
 * hooks keep per-render state inside a frame object driven by check.mjs
 * (__begin/__end), so components can be rendered and re-rendered without a DOM.
 */

let current = null;

function createElement(type, config) {
  const props = {};
  if (config) {
    for (const key of Object.keys(config)) props[key] = config[key];
  }
  if (arguments.length > 2) {
    const children = [];
    for (let i = 2; i < arguments.length; i++) children.push(arguments[i]);
    if (children.length === 1) props.children = children[0];
    else props.children = children;
  }
  return { $$el: true, type, props };
}

function useState(initial) {
  const frame = current;
  const index = frame.i++;
  if (!(index in frame.state)) {
    frame.state[index] = typeof initial === 'function' ? initial() : initial;
  }
  const set = (value) => {
    frame.state[index] = typeof value === 'function' ? value(frame.state[index]) : value;
  };
  return [frame.state[index], set];
}

function useMemo(factory, deps) {
  const frame = current;
  const index = frame.i++;
  const prev = frame.memoDeps[index];
  const changed = !prev || !deps || deps.length !== prev.length
    || deps.some((dep, i) => dep !== prev[i]);
  if (changed) {
    frame.memoDeps[index] = deps ? deps.slice() : [];
    frame.memo[index] = factory();
  }
  return frame.memo[index];
}

function useCallback(fn) {
  return fn;
}

/**
 * useRef keeps the SAME mutable box inside the frame across re-renders,
 * exactly like React: frame.state is the per-component persistent store.
 */
function useRef(initial) {
  const frame = current;
  const index = frame.i++;
  if (!(index in frame.state)) {
    frame.state[index] = { current: initial === undefined ? null : initial };
  }
  return frame.state[index];
}

function useEffect(fn) {
  current.effects.push(fn);
}

module.exports = {
  version: 'test-stub',
  createElement,
  useState,
  useMemo,
  useCallback,
  // useRef 之前就定义了却没导出：0.2.7 的弹窗用它挂容器与焦点归还目标，
  // 少了这一行渲染就直接 TypeError（真实 react 一直有）。
  useRef,
  useEffect,
  __begin(frame) {
    current = frame;
    frame.i = 0;
  },
  __end() {
    current = null;
  },
};
