const expo=require('jest-expo/jest-preset')
module.exports={
  ...expo,
  testTimeout:30000,
  transformIgnorePatterns:expo.transformIgnorePatterns.map(pattern=>
    pattern.replace('node_modules/(?!','node_modules/(?!react-redux/|@reduxjs/|redux/|redux-thunk/|immer/|reselect/|react-hook-form/|zod/|'))
}
