// CloudFront Function (cloudfront-js-2.0), event "viewer response". NOT deployed or tested on AWS.
// The pages carry their own CSP in a <meta>; this header only adds what a <meta> cannot (frame-ancestors).
function handler(event) {
  var h = event.response.headers;
  var set = {
    'x-robots-tag': 'noai, noimageai, noarchive',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'cross-origin-opener-policy': 'same-origin',
    'cross-origin-resource-policy': 'same-origin',
    'strict-transport-security': 'max-age=31536000; includeSubDomains',
    'content-security-policy': "frame-ancestors 'none'",
  };
  for (var name in set) h[name] = { value: set[name] };
  return event.response;
}
