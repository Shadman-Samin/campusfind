// Old bookmarked routes keep their destination in the unified app.
// There is no second application or independent account state.
// Redirects replace history so the Back button still feels natural.
const aliases={activity:'recovery',architecture:'how','report-form':'report',simulation:'how'};
const hash=location.hash.slice(1);location.replace('/'+location.search+'#'+(aliases[hash]||hash||'home'));
