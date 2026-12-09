const supervisorRoutes = require('./routes/supervisorRoutes');
console.log('type', typeof supervisorRoutes);
if (supervisorRoutes && supervisorRoutes.stack) {
  console.log('stack len', supervisorRoutes.stack.length);
  supervisorRoutes.stack.forEach((layer, i) => {
    const path = layer.route ? layer.route.path : layer.name;
    const methods = layer.route ? Object.keys(layer.route.methods).join(',') : '';
    console.log(i, path, methods);
  });
} else {
  console.log('no stack');
}
