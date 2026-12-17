function handler(event) {
  let request = event.request;
  let uri = request.uri;

  if (uri === "/" || uri.startsWith("/assets/")) {
    return request;
  }

  if (uri.endsWith("/")) {
    request.uri = uri + "index.html";
  } else if (uri.lastIndexOf(".") < uri.lastIndexOf("/")) {
    request.uri = uri + "/index.html";
  }

  return request;
}
