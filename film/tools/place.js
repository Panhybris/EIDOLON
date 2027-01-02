// Where a layer of a cut film stands at a moment of its own time. The film tool and
// the Panstudio window both use this one sum.
(function(root,api){if(typeof module==='object'&&module.exports)module.exports=api;else root.EidPlace=api;})(globalThis,{
  position(layer,t) {
    let prev = {t:0,x:layer.x,y:layer.y};
    for (const q of layer.keys) {
      if (t <= q.t) {
        const u = Math.max(0,(t-prev.t)/(q.t-prev.t));
        const f = q.smooth ? u*u*(3-2*u) : u;
        return [prev.x+(q.x-prev.x)*f,prev.y+(q.y-prev.y)*f];
      }
      prev = q;
    }
    return [prev.x,prev.y];
  },
  // How much of a layer shows: its own share, and its way in and out.
  strength(layer,t) {
    let a=layer.opacity;
    if(layer.fadeIn&&t<layer.fadeIn)a*=Math.max(0,t/layer.fadeIn);
    if(layer.fadeOut&&t>layer.d-layer.fadeOut)a*=Math.max(0,(layer.d-t)/layer.fadeOut);
    return a;
  }
});
