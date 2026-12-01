document.addEventListener('DOMContentLoaded', function () {
  // Navbar burger toggle (mobile).
  var burger = document.querySelector('.navbar-burger');
  var menu = document.querySelector('.navbar-menu');
  if (burger && menu) {
    burger.addEventListener('click', function () {
      burger.classList.toggle('is-active');
      menu.classList.toggle('is-active');
    });
  }

  // Placeholder links: do nothing until the real URLs are filled in.
  document.querySelectorAll('a.is-mock').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); });
  });
});
